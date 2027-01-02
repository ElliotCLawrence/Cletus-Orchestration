//! Reads Efficient runs and passes on what the user asks for.
//! Uses the same files as the skill's web viewer (view.mjs and requests.mjs); keep the two in step.
use serde_json::{json, Map, Value};
use std::collections::{HashMap, HashSet};
use std::fs;
use std::io::{Read, Seek, SeekFrom};
use std::path::{Path, PathBuf};
use std::process::{Command, Stdio};
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::{Arc, Mutex};
use std::time::{Duration, SystemTime, UNIX_EPOCH};

const MAX_FILE: u64 = 5_000_000;
const LOCK_FRESH: Duration = Duration::from_secs(5 * 60);

pub fn read_json(file: &Path) -> Option<Value> {
    let meta = fs::symlink_metadata(file).ok()?;
    if !meta.is_file() || meta.len() > MAX_FILE {
        return None;
    }
    serde_json::from_slice(&fs::read(file).ok()?).ok()
}
pub fn text<'a>(v: &'a Value, key: &str) -> &'a str {
    v[key].as_str().unwrap_or("")
}
fn list<'a>(v: &'a Value, key: &str) -> &'a [Value] {
    v[key].as_array().map(Vec::as_slice).unwrap_or(&[])
}
pub fn tasks(run: &Value) -> &[Value] {
    list(&run["status"], "tasks")
}
fn busy_state(status: &Value) -> bool {
    matches!(text(status, "state"), "running" | "waiting")
}
pub fn active(run: &Value) -> bool {
    busy_state(&run["status"]) && run["interrupted"] != json!(true)
}
fn age(file: &Path) -> Option<Duration> {
    let changed = fs::metadata(file).ok()?.modified().ok()?;
    Some(SystemTime::now().duration_since(changed).unwrap_or_default())
}

fn log_tail(file: &Path) -> Vec<Value> {
    const BYTES: u64 = 60_000;
    let read = || -> std::io::Result<Vec<Value>> {
        if !fs::symlink_metadata(file)?.is_file() {
            return Ok(vec![]);
        }
        let mut f = fs::File::open(file)?;
        let size = f.metadata()?.len();
        f.seek(SeekFrom::Start(size.saturating_sub(BYTES)))?;
        let mut bytes = vec![];
        f.take(BYTES).read_to_end(&mut bytes)?;
        // A line cut in half at either end is not valid JSON, so it is left out.
        let mut lines: Vec<Value> = String::from_utf8_lossy(&bytes).lines().filter_map(|l| serde_json::from_str(l).ok()).filter(Value::is_object).collect();
        Ok(lines.split_off(lines.len().saturating_sub(60)))
    };
    read().unwrap_or_default()
}

fn requests(run_dir: &Path) -> Vec<Value> {
    let Ok(entries) = fs::read_dir(run_dir.join("requests")) else { return vec![] };
    let mut files: Vec<PathBuf> = entries.flatten().map(|e| e.path()).filter(|p| p.extension().is_some_and(|x| x == "json")).collect();
    files.sort();
    files.iter().filter_map(|f| read_json(f)).map(|r| json!({ "action": r["action"], "task": r["task"] })).collect()
}
fn asked(run: &Value, action: &str, task: Option<&str>) -> bool {
    list(run, "requests").iter().any(|r| text(r, "action") == action && task.is_none_or(|t| text(r, "task") == t))
}
fn add_request(run_dir: &Path, request: &Value) -> std::io::Result<PathBuf> {
    static COUNT: AtomicU64 = AtomicU64::new(0);
    let dir = run_dir.join("requests");
    fs::create_dir_all(&dir)?;
    let now = SystemTime::now().duration_since(UNIX_EPOCH).unwrap_or_default().as_millis();
    let name = format!("{now}-{}-{}.json", std::process::id(), COUNT.fetch_add(1, Ordering::Relaxed));
    let temp = dir.join(format!("{name}.tmp"));
    fs::write(&temp, request.to_string())?;
    fs::rename(&temp, dir.join(&name))?;
    Ok(dir.join(name))
}

type Done = Box<dyn FnOnce(bool) + Send>;
type Start = dyn Fn(&Value, &str, &Path, Done) -> Result<(), String> + Send + Sync;

#[derive(Default)]
struct State {
    last_good: HashMap<String, Value>,       // shown if a file is caught mid-write
    starting: HashMap<String, String>,       // project -> the run being started there
    failed: HashMap<String, String>,         // run -> why it did not start
    handed: HashSet<String>,                 // runs given a retry while active
}

#[derive(Clone)]
pub struct Runs {
    cache: PathBuf,
    state: Arc<Mutex<State>>,
    start: Arc<Start>,
}

impl Runs {
    /// `cache` is ~/.cache/herdr-orchestration, where the skill records projects and queues.
    pub fn new(cache: PathBuf) -> Self {
        Self::with_start(cache, Arc::new(start_run))
    }
    pub fn with_start(cache: PathBuf, start: Arc<Start>) -> Self {
        Runs { cache, state: Arc::default(), start }
    }

    fn state(&self) -> std::sync::MutexGuard<'_, State> {
        self.state.lock().unwrap_or_else(|e| e.into_inner())
    }
    fn queue_file(&self, folder: &str, name: &str) -> Option<String> {
        Some(read_json(&self.cache.join("autopilot-queues.json"))?[format!("{folder}|{name}")].as_str()?.to_owned())
    }

    fn all(&self) -> Vec<Value> {
        let projects = read_json(&self.cache.join("autopilot-projects.json")).unwrap_or_default();
        let mut runs: Vec<Value> = projects.as_array().into_iter().flatten().filter_map(Value::as_str).flat_map(|p| self.project(p)).collect();
        // Active runs first, then the newest.
        runs.sort_by(|a, b| active(b).cmp(&active(a)).then_with(|| text(&b["status"], "updatedAt").cmp(text(&a["status"], "updatedAt"))));
        runs
    }
    fn project(&self, folder: &str) -> Vec<Value> {
        let home = Path::new(folder).join(".orchestration").join("autopilot");
        let lock = home.join("run.lock");
        let pid = fs::read_to_string(&lock).ok().and_then(|t| t.trim().parse::<u64>().ok());
        let fresh = age(&lock).is_some_and(|a| a < LOCK_FRESH);
        let Ok(entries) = fs::read_dir(&home) else { return vec![] };
        let mut runs = vec![];
        for entry in entries.flatten().filter(|e| e.file_type().is_ok_and(|t| t.is_dir())) {
            let name = entry.file_name().to_string_lossy().into_owned();
            let id = format!("{folder}|{name}");
            if let Some(status) = read_json(&entry.path().join("status.json")).filter(|s| s["version"] == 1 && s["tasks"].is_array()) {
                self.state().last_good.insert(id.clone(), status);
            }
            let Some(status) = self.state().last_good.get(&id).cloned() else { continue };
            // The run touches its lock every minute, so an old or missing lock means it died or the computer slept.
            let alive = fresh && pid.is_some() && pid == status["pid"].as_u64();
            let project = Path::new(folder).file_name().map(|n| n.to_string_lossy().into_owned()).unwrap_or_default();
            runs.push(json!({
                "id": id, "folder": folder, "name": name, "project": project, "interrupted": busy_state(&status) && !alive,
                "status": status, "events": log_tail(&entry.path().join("log.jsonl")), "requests": requests(&entry.path()),
            }));
        }
        runs
    }

    /// Everything the page shows about runs.
    pub fn read(&self) -> Vec<Value> {
        let mut runs = self.all();
        for run in &mut runs {
            let (id, folder, name) = (text(run, "id").to_owned(), text(run, "folder").to_owned(), text(run, "name").to_owned());
            let startable = self.queue_file(&folder, &name).is_some();
            let state = self.state();
            let starting = state.starting.get(&folder) == Some(&id) && !active(run);
            let problem = state.failed.get(&id).cloned();
            drop(state);
            let run: &mut Map<String, Value> = run.as_object_mut().expect("a run is an object");
            run.insert("starting".into(), starting.into());
            run.insert("startable".into(), startable.into());
            if let Some(p) = problem {
                run.insert("problem".into(), p.into());
            }
        }
        runs
    }

    fn dir(run: &Value) -> PathBuf {
        Path::new(text(run, "folder")).join(".orchestration").join("autopilot").join(text(run, "name"))
    }
    fn busy(&self, runs: &[Value], folder: &str) -> bool {
        self.state().starting.contains_key(folder) || runs.iter().any(|r| text(r, "folder") == folder && active(r))
    }

    /// Starts a queue again. The path comes from the user's home folder, so a project's own files cannot choose what runs.
    fn launch(&self, run: &Value) -> Result<(), String> {
        let (id, folder) = (text(run, "id").to_owned(), text(run, "folder").to_owned());
        let file = self.queue_file(&folder, text(run, "name")).filter(|f| Path::new(f).is_file())
            .ok_or("The queue file for this run could not be found. Start it from your agent instead.")?;
        let runner = read_json(&self.cache.join("autopilot-runner.json")).ok_or("Start one run from your agent first, so that the app knows how to run Efficient.")?;
        let output = Self::dir(run).join("page-start.txt");
        let before = text(&run["status"], "updatedAt").to_owned();
        {
            let mut state = self.state();
            state.failed.remove(&id);
            state.starting.insert(folder.clone(), id.clone());
        }
        let (me, out, project) = (self.clone(), output.clone(), folder.clone());
        let done = Box::new(move |ok: bool| {
            let after = me.all().into_iter().find(|r| text(r, "id") == id);
            let mut state = me.state();
            state.starting.remove(&project);
            if !ok && after.is_none_or(|r| text(&r["status"], "updatedAt") == before) {
                let said = fs::read_to_string(&out).unwrap_or_default();
                let said: String = said.trim().chars().rev().take(600).collect::<Vec<_>>().into_iter().rev().collect();
                state.failed.insert(id, if said.is_empty() { "The run could not be started.".into() } else { said });
            }
        });
        (self.start)(&runner, &file, &output, done).inspect_err(|_| {
            self.state().starting.remove(&folder);
        })
    }

    pub fn act(&self, request: &Value) -> Result<(), String> {
        let (id, action, task) = (text(request, "id"), text(request, "action"), text(request, "task"));
        let runs = self.all();
        let run = runs.iter().find(|r| text(r, "id") == id).ok_or("That run no longer exists.")?;
        let folder = text(run, "folder");
        let status = tasks(run).iter().find(|t| text(t, "id") == task).map(|t| text(t, "status")).unwrap_or("");
        // A run that is starting reads its requests soon.
        let on = active(run) || self.state().starting.get(folder).is_some_and(|s| s == id);
        let add = |r: Value| add_request(&Self::dir(run), &r).map_err(|e| format!("The request could not be saved: {e}"));
        match action {
            "pause" | "stop" if on => add(json!({ "action": action })).map(drop),
            "pause" | "stop" => Err("This run is not active.".into()),
            "skip" if status == "pending" => add(json!({ "action": action, "task": task })).map(drop),
            "skip" => Err("Only a task that has not started can be skipped.".into()),
            "retry" => {
                let answer = &request["answer"];
                if !matches!(status, "parked" | "skipped") {
                    return Err("This task is not waiting for you.".into());
                }
                if !(answer.is_null() || answer.as_str().is_some_and(|a| a.encode_utf16().count() <= 4000)) {
                    return Err("Keep the answer under 4,000 characters.".into());
                }
                if asked(run, "retry", Some(task)) {
                    return Err("This task is already set to try again.".into());
                }
                if !on && self.busy(&runs, folder) {
                    return Err("Another run is active in this project. Try again when it finishes.".into());
                }
                let file = add(json!({ "action": action, "task": task, "answer": answer }))?;
                if on {
                    self.state().handed.insert(id.to_owned());
                    return Ok(());
                }
                self.launch(run).inspect_err(|_| {
                    let _ = fs::remove_file(file);
                })
            }
            "resume" if on => Err("This run is already active.".into()),
            "resume" if self.busy(&runs, folder) => Err("Another run is active in this project. Try again when it finishes.".into()),
            "resume" => self.launch(run),
            _ => Err("Unknown action.".into()),
        }
    }

    /// A run can finish just as an answer is sent. Start it again so that the answer is used.
    pub fn follow_up(&self) {
        let handed: Vec<String> = self.state().handed.iter().cloned().collect();
        if handed.is_empty() {
            return;
        }
        let runs = self.all();
        for id in handed {
            let run = runs.iter().find(|r| text(r, "id") == id);
            if let Some(r) = run {
                let still = asked(r, "retry", None);
                if (active(r) && still) || (!active(r) && self.busy(&runs, text(r, "folder"))) {
                    continue;
                }
            }
            self.state().handed.remove(&id);
            if let Some(r) = run.filter(|r| text(&r["status"], "state") == "finished" && asked(r, "retry", None)) {
                if let Err(e) = self.launch(r) {
                    self.state().failed.insert(id, e);
                }
            }
        }
    }
}

/// Runs the skill's script the same way it was last run by hand or by an agent. An app opened from the Mac Finder
/// or a Linux menu does not get the terminal's PATH, so the recorded one is used to find codex and claude.
fn start_run(runner: &Value, queue: &str, output: &Path, done: Done) -> Result<(), String> {
    let (node, script) = (text(runner, "node"), text(runner, "script"));
    if !Path::new(node).is_file() || !Path::new(script).is_file() {
        return Err("The Efficient skill or Node.js has moved. Start one run from your agent, then try again.".into());
    }
    let out = fs::File::create(output).map_err(|e| e.to_string())?;
    let err = out.try_clone().map_err(|e| e.to_string())?;
    let mut command = Command::new(node);
    command.args([script, queue]).env("PATH", text(runner, "path")).stdin(Stdio::null()).stdout(out).stderr(err);
    // Otherwise the run would take the Herdr space of the agent that opened the app.
    for name in crate::herdr::TERMINAL {
        command.env_remove(name);
    }
    if let Some(home) = std::env::home_dir() {
        command.current_dir(home);
    }
    own_group(&mut command);
    let mut child = command.spawn().map_err(|e| format!("The run could not be started: {e}"))?;
    std::thread::spawn(move || done(child.wait().is_ok_and(|s| s.success())));
    Ok(())
}

/// Keeps a run going when the app closes, and stops Windows from flashing a console.
#[cfg(windows)]
fn own_group(command: &mut Command) {
    use std::os::windows::process::CommandExt;
    command.creation_flags(0x0800_0000 | 0x0000_0200); // CREATE_NO_WINDOW | CREATE_NEW_PROCESS_GROUP
}
#[cfg(unix)]
fn own_group(command: &mut Command) {
    use std::os::unix::process::CommandExt;
    command.process_group(0);
}
