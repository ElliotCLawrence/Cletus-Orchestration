use crate::herdr;
use crate::notices::{mood, Mood, Watcher};
use crate::runs::{text, Runs};
use serde_json::{json, Value};
use std::fs;
use std::path::PathBuf;
use std::sync::atomic::{AtomicU32, Ordering};
use std::sync::{Arc, Mutex};

type Started = Arc<Mutex<Vec<(String, PathBuf, Box<dyn FnOnce(bool) + Send>)>>>;

struct Fixture {
    root: PathBuf,
    runs: Runs,
    started: Started,
}
impl Drop for Fixture {
    fn drop(&mut self) {
        let _ = fs::remove_dir_all(&self.root);
    }
}
impl Fixture {
    fn new() -> Self {
        static COUNT: AtomicU32 = AtomicU32::new(0);
        let root = std::env::temp_dir().join(format!("cletus-test-{}-{}", std::process::id(), COUNT.fetch_add(1, Ordering::Relaxed)));
        let cache = root.join("cache");
        fs::create_dir_all(&cache).unwrap();
        fs::create_dir_all(root.join("project/.orchestration/autopilot/demo")).unwrap();
        let started: Started = Arc::default();
        let log = started.clone();
        let start = move |_: &Value, file: &str, out: &std::path::Path, done| {
            log.lock().unwrap().push((file.to_owned(), out.to_owned(), done));
            Ok(())
        };
        let f = Fixture { runs: Runs::with_start(cache, Arc::new(start)), root, started };
        f.cache("projects", json!([f.project()]));
        f
    }
    fn project(&self) -> String {
        self.root.join("project").to_string_lossy().into_owned()
    }
    fn home(&self) -> PathBuf {
        self.root.join("project/.orchestration/autopilot")
    }
    fn cache(&self, name: &str, value: Value) {
        fs::write(self.root.join(format!("cache/autopilot-{name}.json")), value.to_string()).unwrap();
    }
    fn save(&self, state: &str, tasks: &[(&str, &str)]) {
        let tasks: Vec<Value> = tasks.iter().map(|(id, s)| json!({ "id": id, "title": id, "status": s })).collect();
        fs::write(self.home().join("demo/status.json"), json!({ "version": 1, "name": "demo", "state": state, "pid": 42, "updatedAt": "2026-01-01", "tasks": tasks }).to_string()).unwrap();
    }
    fn lock(&self, pid: &str) {
        fs::write(self.home().join("run.lock"), pid).unwrap();
    }
    fn act(&self, action: &str, task: &str, answer: Value) -> Result<(), String> {
        self.runs.act(&json!({ "id": format!("{}|demo", self.project()), "action": action, "task": task, "answer": answer }))
    }
    fn requests(&self) -> Vec<Value> {
        let mut files: Vec<_> = fs::read_dir(self.home().join("demo/requests")).into_iter().flatten().flatten().map(|e| e.path()).collect();
        files.sort();
        files.iter().map(|f| serde_json::from_slice(&fs::read(f).unwrap()).unwrap()).collect()
    }
    fn started(&self) -> usize {
        self.started.lock().unwrap().len()
    }
}
fn says(result: Result<(), String>, part: &str) {
    let error = result.expect_err(part);
    assert!(error.contains(part), "{error}");
}

#[test]
fn a_run_is_active_only_while_its_own_lock_is_fresh() {
    let f = Fixture::new();
    f.save("running", &[]);
    let interrupted = || f.runs.read()[0]["interrupted"].clone();
    assert_eq!(interrupted(), true);
    f.lock("42");
    assert_eq!(interrupted(), false);
    f.lock("43");
    assert_eq!(interrupted(), true);
    f.lock("42");
    let old = std::time::SystemTime::now() - std::time::Duration::from_secs(600);
    fs::File::options().write(true).open(f.home().join("run.lock")).unwrap().set_modified(old).unwrap();
    assert_eq!(interrupted(), true);
}

#[test]
fn a_half_written_status_keeps_the_last_good_one() {
    let f = Fixture::new();
    f.save("paused", &[("one", "parked")]);
    fs::write(f.home().join("demo/log.jsonl"), "{\"event\":\"building\"}\n{\"event\":\"te").unwrap();
    assert_eq!(f.runs.read()[0]["events"], json!([{ "event": "building" }]));
    fs::write(f.home().join("demo/status.json"), "{\"version\":").unwrap();
    assert_eq!(text(&f.runs.read()[0]["status"], "state"), "paused");
}

#[test]
fn buttons_only_do_what_fits_the_state_of_the_run() {
    let f = Fixture::new();
    f.save("paused", &[("one", "parked"), ("two", "pending"), ("three", "parked")]);
    says(f.act("pause", "", Value::Null), "not active");
    says(f.act("resume", "", Value::Null), "could not be found");
    says(f.act("retry", "one", Value::Null), "could not be found");
    assert!(f.requests().is_empty(), "a retry that cannot start leaves nothing behind");
    says(f.act("retry", "two", Value::Null), "not waiting");
    says(f.act("retry", "one", json!("x".repeat(4001))), "4,000");
    says(f.act("retry", "one", json!({ "a": 1 })), "4,000");
    says(f.act("format-disk", "", Value::Null), "Unknown");

    let queue = f.root.join("queue.json");
    fs::write(&queue, "{}").unwrap();
    let key = format!("{}|demo", f.project());
    f.cache("queues", json!({ key: queue }));
    says(f.act("resume", "", Value::Null), "Start one run from your agent");
    f.cache("runner", json!({}));
    f.act("retry", "one", json!("Blue")).unwrap();
    assert_eq!(f.requests(), [json!({ "action": "retry", "task": "one", "answer": "Blue" })]);
    assert_eq!(f.runs.read()[0]["starting"], true);
    says(f.act("resume", "", Value::Null), "already active");
    f.act("retry", "three", Value::Null).unwrap();
    assert_eq!((f.requests().len(), f.started()), (2, 1), "an answer is accepted while the run starts");
    let (file, out, done) = f.started.lock().unwrap().pop().unwrap();
    assert_eq!(PathBuf::from(file), queue);
    fs::write(out, "It broke").unwrap();
    done(false);
    assert_eq!(f.runs.read()[0]["problem"], "It broke");
    assert_eq!(f.runs.read()[0]["starting"], false);
}

#[test]
fn an_answer_sent_as_a_run_ends_starts_it_again() {
    let f = Fixture::new();
    let queue = f.root.join("queue.json");
    fs::write(&queue, "{}").unwrap();
    f.cache("queues", json!({ format!("{}|demo", f.project()): queue }));
    f.cache("runner", json!({}));
    f.lock("42");
    f.save("running", &[("one", "parked"), ("two", "pending")]);
    f.act("retry", "one", json!("Red")).unwrap();
    says(f.act("retry", "one", Value::Null), "already set");
    f.act("skip", "two", Value::Null).unwrap();
    f.runs.follow_up();
    assert_eq!(f.started(), 0);
    f.save("finished", &[("one", "parked")]);
    fs::remove_file(f.home().join("run.lock")).unwrap();
    f.runs.follow_up();
    f.runs.follow_up();
    assert_eq!(f.started(), 1);
}

fn run(state: &str, reason: &str, tasks: Value) -> Value {
    json!({ "id": "p|demo", "folder": "p", "name": "demo", "interrupted": false, "status": { "state": state, "reason": reason, "tasks": tasks } })
}
#[test]
fn notifications_cover_changes_that_matter_once() {
    let stuck = json!({ "id": "a", "title": "Import", "status": "parked", "reason": "**BLOCKED:** Replace or copy?" });
    let mut w = Watcher::default();
    assert!(w.look(&[run("running", "", json!([stuck]))]).is_empty(), "old news on opening");
    let mut w = Watcher::default();
    w.look(&[]);
    let first = w.look(&[run("running", "", json!([stuck]))]);
    assert_eq!((first[0].title.as_str(), first[0].body.as_str(), first.len()), ("Needs you: Import", "Replace or copy?", 1));
    assert!(w.look(&[run("running", "", json!([stuck]))]).is_empty());
    assert!(w.look(&[run("paused", "Paused from the progress page. Resume when you are ready.", json!([stuck]))]).is_empty(), "you did that yourself");
    let done = w.look(&[run("finished", "", json!([{ "id": "a", "title": "Import", "status": "passed" }]))]);
    assert_eq!((done[0].title.as_str(), done[0].body.as_str()), ("demo finished", "1 of 1 tasks passed"));
    let paused = w.look(&[run("paused", "Paused for usage (codex)", json!([]))]);
    assert_eq!((paused[0].title.as_str(), paused[0].body.as_str()), ("demo paused", "Paused for usage (codex)"));
}

#[test]
fn the_tray_ignores_older_runs_of_a_project() {
    let parked = json!([{ "id": "a", "status": "parked" }]);
    assert_eq!(mood(&[run("finished", "", json!([])), run("finished", "", parked.clone())], &Value::Null).0, Mood::Idle);
    assert_eq!(mood(&[run("running", "", json!([]))], &Value::Null).0, Mood::Working);
    assert_eq!(mood(&[run("running", "", parked)], &Value::Null), (Mood::NeedsYou, "1 task for you to look at, 1 run active".into()));
}

#[test]
fn a_terminal_whose_agent_quit_is_not_listed() {
    let t = |address: &str, agent: &str, status: Value| json!({ "address": address, "agent": agent, "cwd": "C:\\git\\shop", "state": "live", "status": status, "where": "shop / 1" });
    let listing = json!({ "terminals": [t("t1", "claude-code", "working".into()), t("t2", "powershell.exe", Value::Null), t("t3", "claude-code", "done".into()), t("t4", "codex", "working".into())] });
    let front = |name: &str, pid: u64| herdr::detail(&json!({ "pid": 7, "foreground": { "name": name, "pid": pid } }));
    let found = herdr::agents(&listing, false, |t| match t["address"].as_str() {
        Some("t1") => front("claude.exe", 9),
        Some("t3") => front("powershell.exe", 7),
        _ => front("powershell.exe", 9), // a tool the agent is running
    });
    let left: Vec<&str> = found["list"].as_array().unwrap().iter().filter_map(|a| a["address"].as_str()).collect();
    assert_eq!(left, ["t1", "t4"]);
}

#[test]
fn a_space_with_no_agent_in_it_still_counts_as_open() {
    let listing = json!({ "terminals": [
        { "address": "t1", "state": "live", "where": "Shop / 1" },
        { "address": "t2", "state": "live", "where": "Shop / 2", "agent": "codex", "status": "idle" },
        { "address": "t3", "state": "finished", "where": "Old / 1" },
        { "address": "t4", "state": "live", "where": "" },
        { "address": "t5", "state": "live", "where": "Shop / 1" },
        { "address": "box/t1", "state": "live", "where": "Lab / 1" },
    ] });
    // Two spaces can share a name, so they are told apart by their id.
    let found = herdr::agents(&listing, true, |t| {
        assert!(["t1", "t2", "t5"].contains(&t["address"].as_str().unwrap()), "only live terminals in a tab on this computer are asked about");
        json!({ "shell": true, "space": if t["address"] == "t5" { "sp2" } else { "sp1" } })
    });
    assert_eq!(found["spaces"], json!([{ "id": "sp1", "name": "Shop" }, { "id": "sp2", "name": "Shop" }]));
    assert!(found["list"].as_array().is_some_and(|l| l.is_empty()));
}

#[test]
fn agents_on_other_computers_stay_hidden_until_asked_for() {
    let listing = json!({ "terminals": [
        { "address": "t1", "agent": "codex", "cwd": "C:\\git\\shop", "state": "live", "status": "working", "where": "shop / 1", "argv": ["secret prompt"] },
        { "address": "t2", "agent": null, "cwd": "/", "state": "live", "status": null },
        { "address": "work/t5", "agent": "claude-code", "cwd": "/home/me/private", "state": "live", "status": "idle", "where": "private" } ] });
    let here = herdr::agents(&listing, false, |_| Value::Null);
    assert_eq!(here["list"].as_array().unwrap().len(), 1);
    assert_eq!((&here["list"][0]["folder"], &here["others"]), (&json!("shop"), &json!(1)));
    assert_eq!(here["list"][0]["space"], "shop");
    assert_eq!(herdr::detail(&json!({ "labels": { "herdr.space": "sp1" } }))["space"], "sp1");
    assert_eq!(here["list"][0]["path"], "C:\\git\\shop", "two projects can share a name");
    assert!(!here.to_string().contains("private") && !here.to_string().contains("secret"));
    let all = herdr::agents(&listing, true, |t| { assert_eq!(t["address"], "t1", "other computers are not asked for details"); assert!(t["agent"].is_string() && t["cwd"].is_string(), "enough to look up the model"); Value::Null });
    assert_eq!(all["list"][1]["computer"], "work");
}

#[test]
fn agent_details_keep_the_model_and_helpers_but_not_the_prompt() {
    let d = herdr::detail(&json!({ "parent": "t1", "argv": ["powershell.exe", "-Command", "& 'codex.exe' '--model' 'gpt-6.3-astra' 'my secret prompt'"],
        "records": { "a": { "state": "working", "title": "Run tests" }, "b": { "state": "done", "title": "Old" } } }));
    assert_eq!((&d["parent"], &d["model"]), (&json!("t1"), &json!("gpt-6.3-astra")));
    assert_eq!(d["jobs"], json!([{ "id": "a", "state": "working", "title": "Run tests" }]));
    assert!(!d.to_string().contains("secret"));
    assert!(herdr::detail(&json!({ "argv": ["claude", "--model", "<b>x</b>"] }))["model"].is_null());
}

#[test]
fn a_model_comes_from_the_newest_session_of_that_folder() {
    let f = Fixture::new();
    let claude = f.root.join(".claude/projects/C--git-shop");
    fs::create_dir_all(&claude).unwrap();
    fs::write(claude.join("a.jsonl"), "{\"message\":{\"model\":\"claude-opus-5-6\"}}\n{\"message\":{\"model\":\"<synthetic>\"}}\n{\"type\":\"user\"}\n").unwrap();
    assert_eq!(herdr::session_model(&f.root, "claude-code", "C:\\git\\shop", 0).as_deref(), Some("claude-opus-5-6"));
    assert_eq!(herdr::session_model(&f.root, "claude-code", "C:\\git\\shop", u128::MAX), None, "older than the agent");
    let codex = f.root.join(".codex/sessions/2026/12/28");
    fs::create_dir_all(&codex).unwrap();
    for (name, cwd, model) in [("1", "/git/shop", "gpt-a"), ("2", "/git/other", "gpt-b")] {
        fs::write(codex.join(format!("{name}.jsonl")), json!({ "type": "turn_context", "payload": { "cwd": cwd, "model": model } }).to_string()).unwrap();
    }
    assert_eq!(herdr::session_model(&f.root, "codex", "/git/shop", 0).as_deref(), Some("gpt-a"));
}

#[test]
fn keys_answer_only_the_question_on_screen_and_text_never_does() {
    use herdr::allowed;
    assert!(allowed("key", "2", "blocked", "Run it?", "Run it?").is_ok());
    assert!(allowed("key", "2", "blocked", "Run it?", "Delete it?").unwrap_err().contains("changed"));
    assert!(allowed("key", "1", "working", "x", "x").is_err());
    for key in ["ctrl+c", "y", "", "1 enter"] {
        assert!(allowed("key", key, "blocked", "x", "x").is_err(), "{key}");
    }
    assert!(allowed("send", "Go on", "idle", "", "x").is_ok());
    assert!(allowed("send", "yes", "blocked", "x", "x").is_err(), "its Enter could approve something");
    assert!(allowed("send", "a\u{1b}[A", "idle", "", "").is_err());
    assert!(allowed("send", "  ", "idle", "", "").is_err());
    assert!(allowed("kill", "", "idle", "", "").is_err());
    for address in ["work/t5", "--all", "t1;x", ""] {
        assert!(herdr::act(std::path::Path::new("nowhere"), address, "key", "1", "").unwrap_err().contains("this computer"), "{address}");
    }
}

#[test]
fn a_stuck_agent_is_announced_once_and_turns_the_tray_amber() {
    let list = |status: &str, since: u64| json!({ "state": "ready", "list": [
        { "address": "t1", "status": status, "since": since, "where": "Shop / 1", "computer": null },
        { "address": "work/t2", "status": "blocked", "since": 0, "where": "Private", "computer": "work" }] });
    let mut w = crate::notices::AgentWatcher::default();
    assert!(w.look(&list("working", 0), 100_000).is_empty());
    assert!(w.look(&list("blocked", 100_000), 102_000).is_empty(), "it may answer itself");
    assert_eq!(w.look(&list("blocked", 100_000), 106_000)[0].title, "Needs you: Shop / 1");
    assert!(w.look(&list("blocked", 100_000), 120_000).is_empty(), "only once");
    assert!(w.look(&json!({ "state": "closed" }), 121_000).is_empty());
    assert!(w.look(&list("blocked", 100_000), 122_000).is_empty(), "nor after a failed look");
    assert_eq!(w.look(&list("blocked", 130_000), 140_000).len(), 1, "a new question");
    assert_eq!(mood(&[], &list("blocked", 0)), (Mood::NeedsYou, "1 agent needs you".into()));
    assert_eq!(mood(&[], &list("idle", 0)).0, Mood::Idle);
}

#[test]
fn an_agent_without_a_tab_is_recognised() {
    let layout = json!({ "spaces": [{ "tabs": [{ "terminals": [{ "terminal": "t1" }] }, { "terminals": [] }] }] });
    assert!(herdr::has_tab(&layout, "t1"));
    assert!(!herdr::has_tab(&layout, "t2") && !herdr::has_tab(&Value::Null, "t1"));
}

#[test]
fn a_finished_agent_is_announced_unless_it_reports_to_another() {
    let list = |status: &str, parent: Value| json!({ "state": "ready", "list": [
        { "address": "t1", "status": "working", "since": 0, "computer": null },
        { "address": "t2", "status": status, "since": 1000, "where": "Shop / 2", "computer": null, "parent": parent },
        { "address": "work/t3", "status": "done", "since": 1000, "where": "Private", "computer": "work" }] });
    let look = |parent: Value| {
        let mut w = crate::notices::AgentWatcher::default();
        w.look(&list("working", parent.clone()), 2000);
        w.look(&list("done", parent), 9000)
    };
    let told = look(Value::Null);
    assert_eq!((told.len(), told[0].title.as_str(), told[0].body.as_str()), (1, "Finished: Shop / 2", "It may be waiting for your reply."));
    assert!(look(json!("t1")).is_empty(), "its lead reads it");
    assert_eq!(look(json!("t9")).len(), 1, "its lead is gone");
    assert_eq!(mood(&[], &list("done", Value::Null)).0, Mood::Idle, "only a certain question turns the tray amber");
}

#[test]
fn two_claude_sessions_in_one_folder_each_get_their_own_model() {
    let f = Fixture::new();
    let (open, sessions) = (f.root.join(".claude/sessions"), f.root.join(".claude/projects/C--git-shop"));
    fs::create_dir_all(&open).unwrap();
    fs::create_dir_all(&sessions).unwrap();
    for (pid, id, model) in [(10, "aa-1", "claude-opus-5-6"), (11, "bb-2", "claude-sonnet-5-6")] {
        fs::write(open.join(format!("{pid}.json")), json!({ "pid": pid, "sessionId": id, "cwd": "C:\\git\\shop" }).to_string()).unwrap();
        fs::write(sessions.join(format!("{id}.jsonl")), json!({ "message": { "model": model } }).to_string()).unwrap();
    }
    assert_eq!(herdr::process_model(&f.root, 10).as_deref(), Some("claude-opus-5-6"));
    assert_eq!(herdr::process_model(&f.root, 11).as_deref(), Some("claude-sonnet-5-6"));
    assert_eq!(herdr::process_model(&f.root, 12), None);
    fs::write(open.join("13.json"), json!({ "pid": 13, "sessionId": "../aa-1", "cwd": "C:\\git\\shop" }).to_string()).unwrap();
    assert_eq!(herdr::process_model(&f.root, 13), None, "not a session name");
}

#[test]
fn usage_is_read_for_platforms_in_use_and_not_too_often() {
    use crate::usage::{in_use, Usage};
    let agents = json!({ "list": [{ "agent": "claude-code", "computer": null }, { "agent": "antigravity", "computer": "work" }] });
    assert_eq!(in_use(&[], &agents), ["claude"], "agents on other computers may use another account");
    let mut r = run("running", "", json!([]));
    r["status"]["platforms"] = json!({ "codex": {}, "claude": {} });
    assert_eq!(in_use(&[r.clone()], &Value::Null), ["codex", "claude"]);
    r["status"]["state"] = "finished".into();
    assert!(in_use(&[r], &Value::Null).is_empty());
    let (mut u, asked) = (Usage::default(), std::cell::Cell::new(0));
    let read = |host: &str| { asked.set(asked.get() + 1); if host == "claude" { json!([{ "name": "five_hour", "used": 8 }]) } else { Value::Null } };
    assert_eq!(u.look(&["claude", "agy"], None, 5, read).as_object().unwrap().len(), 1, "one at a time");
    let both = u.look(&["claude", "agy"], None, 6, read);
    assert_eq!((&both["claude"]["windows"][0]["used"], &both["claude"]["checkedAt"], &both["agy"]["windows"]), (&json!(8), &json!(5), &Value::Null));
    u.look(&["claude", "agy"], None, 7, read);
    assert_eq!(asked.get(), 2, "kept for five minutes");
    assert_eq!(u.look(&["claude"], Some("claude"), 8, read)["claude"]["checkedAt"], 8, "a refresh does not wait");
    let failed = u.look(&["claude"], Some("claude"), 9, |_| Value::Null);
    assert_eq!((&failed["claude"]["checkedAt"], &failed["claude"]["missed"], &failed["claude"]["windows"][0]["used"]), (&json!(8), &json!(9), &json!(8)), "a failed refresh keeps the old numbers and says so");
    assert!(u.look(&["claude"], Some("claude"), 10, read)["claude"]["missed"].is_null());
    u.look(&[], Some("codex"), 11, read);
    assert!(u.look(&[], None, 12, read)["codex"].is_object(), "a refreshed platform stays on the page when it is not in use");
    assert_eq!(crate::usage::known_hosts(&["agy".into(), "other".into(), "codex".into()]), ["codex", "agy"]);
}
