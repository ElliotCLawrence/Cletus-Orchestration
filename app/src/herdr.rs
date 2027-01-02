//! Lists the agents open in Herdr, and passes on what you click or type for one of them. It never acts by itself,
//! never starts Herdr and never stops anything.
use serde_json::{json, Value};
use std::path::{Path, PathBuf};
use std::process::{Command, Stdio};
use std::time::{Duration, Instant};

pub fn find(cache: &Path, program: &str) -> Option<PathBuf> {
    let name = if cfg!(windows) { format!("{program}.exe") } else { program.to_owned() };
    let recorded = crate::runs::read_json(&cache.join("autopilot-runner.json")).and_then(|r| r["path"].as_str().map(str::to_owned));
    let mut folders: Vec<PathBuf> = [std::env::var("PATH").ok(), recorded].into_iter().flatten().flat_map(|p| std::env::split_paths(&p).collect::<Vec<_>>()).collect();
    if let Some(local) = std::env::var_os("LOCALAPPDATA") {
        folders.extend(["herdr-core", "herdr-app"].map(|f| Path::new(&local).join("Programs").join(f)));
    }
    folders.iter().filter(|f| f.is_absolute()).map(|f| f.join(&name)).find(|f| f.is_file())
}

/// What Herdr gives an agent's terminal. The app may have been started from one, but is not part of it.
pub const TERMINAL: [&str; 3] = ["HC_TERMINAL_ID", "HC_TERMINAL_SOCKET", "HC_SCOPE"];

pub fn prepare(program: &Path, args: &[&str]) -> Command {
    let mut command = Command::new(program);
    command.args(args).stdin(Stdio::null()).stdout(Stdio::null()).stderr(Stdio::null());
    // What you send must not look like it came from that agent.
    for name in TERMINAL {
        command.env_remove(name);
    }
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        command.creation_flags(0x0800_0000); // no console window
    }
    command
}

fn run(program: &Path, args: &[&str], seconds: u64) -> Result<String, String> {
    finish(prepare(program, args), seconds)
}
pub fn finish(mut command: Command, seconds: u64) -> Result<String, String> {
    command.stdout(Stdio::piped()).stderr(Stdio::piped());
    fn reader(mut from: impl std::io::Read + Send + 'static) -> std::thread::JoinHandle<String> {
        std::thread::spawn(move || {
            let mut bytes = vec![];
            let _ = from.read_to_end(&mut bytes);
            String::from_utf8_lossy(&bytes).into_owned()
        })
    }
    let mut child = command.spawn().map_err(|_| "Herdr could not be started.")?;
    let out = reader(child.stdout.take().ok_or("no output")?);
    let err = reader(child.stderr.take().ok_or("no output")?);
    let end = Instant::now() + Duration::from_secs(seconds);
    let status = loop {
        if let Some(status) = child.try_wait().map_err(|e| e.to_string())? {
            break status;
        }
        if Instant::now() > end {
            let _ = child.kill();
            let _ = child.wait();
            return Err("Herdr did not answer in time. Check the terminal before trying again.".into());
        }
        std::thread::sleep(Duration::from_millis(30));
    };
    let (out, err) = (out.join().unwrap_or_default(), err.join().unwrap_or_default());
    if status.success() {
        return Ok(out);
    }
    let said = [&out, &err].into_iter().find_map(|t| {
        let error = serde_json::from_str::<Value>(t.trim()).ok()?["error"].take();
        error["message"].as_str().or(error.as_str()).map(str::to_owned)
    });
    let line = said.or_else(|| err.lines().find(|l| !l.trim().is_empty()).map(|l| l.chars().take(200).collect()));
    Err(format!("Herdr said no: {}", line.unwrap_or_else(|| "no reason given".into())))
}
fn ask(hc: &Path, args: &[&str]) -> Option<Value> {
    serde_json::from_str(&run(hc, args, 8).ok()?).ok()
}

const KEYS: [&str; 14] = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "up", "down", "enter", "esc", "tab"];

/// Whether this may be passed on. Keys only answer a waiting question, and only the one you were looking at.
/// Text is refused while a question waits, because its Enter could choose an answer.
pub fn allowed(action: &str, value: &str, status: &str, seen: &str, screen: &str) -> Result<(), &'static str> {
    match action {
        "key" if !KEYS.contains(&value) => Err("That key is not offered here."),
        "key" if status != "blocked" => Err("It is no longer waiting for an answer. Nothing was pressed."),
        "key" if seen != screen => Err("Its screen has changed. Nothing was pressed. Look again, then choose."),
        "send" if status == "blocked" => Err("It is waiting for an answer to a question. Use the keys, or open it in Herdr."),
        "send" if value.trim().is_empty() => Err("Write a message first."),
        "send" if value.chars().count() > 4000 => Err("That message is too long. The limit is 4,000 characters."),
        "send" if value.chars().any(|c| c.is_control() && c != '\n' && c != '\t') => Err("That message has characters that cannot be sent."),
        "key" | "send" => Ok(()),
        _ => Err("Unknown action."),
    }
}

/// Shows an agent's screen, opens it in Herdr, presses a key or sends a message. Only for agents on this computer.
pub fn act(cache: &Path, address: &str, action: &str, value: &str, seen: &str) -> Result<Value, String> {
    if !address.starts_with('t') || address.len() > 12 || !address.chars().all(|c| c.is_ascii_alphanumeric()) {
        return Err("Only agents on this computer can be used from here.".into());
    }
    let hc = find(cache, "hc").ok_or("Herdr Core was not found on this computer.")?;
    if !ask(&hc, &["server", "status", "--json"]).is_some_and(|s| s["pid"].is_u64()) {
        return Err("Herdr is not running.".into());
    }
    if action == "open" {
        let app = find(cache, "herdr-app").ok_or("The Herdr desktop app was not found on this computer.")?;
        // On its own, this opens Herdr's window or brings it to the front. It may keep running, so it is not waited for.
        let mut window = prepare(&app, &[]).spawn().map_err(|_| "Herdr could not be opened.")?;
        std::thread::spawn(move || window.wait());
        // A window that was closed needs a moment before it can show an agent.
        let end = Instant::now() + Duration::from_secs(8);
        loop {
            // An agent without a tab, such as a background one, can only be peeked at. Focusing it would do nothing, without an error.
            let shown = ask(&app, &["ls"]).map(|l| if has_tab(&l, address) { "agent.focus" } else { "terminal.peek" });
            match shown.ok_or("Herdr's window did not open.".into()).and_then(|how| run(&app, &["do", how, "--terminal", address], 8)) {
                Ok(_) => return Ok(Value::Null),
                Err(e) if Instant::now() > end => return Err(e),
                Err(_) => std::thread::sleep(Duration::from_millis(500)),
            }
        }
    }
    let got = ask(&hc, &["get", address, "--json"]).ok_or("That agent is gone.")?;
    let t = if got["terminal"].is_object() { &got["terminal"] } else { &got };
    let status = t["status"]["state"].as_str().filter(|_| t["state"] == "live" && !only_shell(t)).ok_or("That agent is gone.")?;
    let screen = ask(&hc, &["read", address, "--lines", "0", "--json"]).and_then(|r| r["text"].as_str().map(tidy)).ok_or("Its screen could not be read.")?;
    if action == "screen" {
        return Ok(json!({ "text": screen, "status": status }));
    }
    allowed(action, value, status, seen, &screen)?;
    match action {
        "key" => run(&hc, &["keys", address, value], 8)?,
        // Herdr waits up to a minute if someone is typing in that terminal.
        _ => run(&hc, &["send", "--", address, value], 75)?,
    };
    Ok(Value::Null)
}
pub fn has_tab(layout: &Value, address: &str) -> bool {
    let each = |v: &Value, key: &str| v[key].as_array().cloned().unwrap_or_default();
    each(layout, "spaces").iter().flat_map(|s| each(s, "tabs")).flat_map(|t| each(&t, "terminals")).any(|t| t["terminal"] == address)
}
fn tidy(screen: &str) -> String {
    let lines: Vec<&str> = screen.lines().map(str::trim_end).collect();
    let first = lines.iter().position(|l| !l.is_empty()).unwrap_or(0);
    lines[first..].join("\n").trim_end().to_owned()
}

/// Only the shell the terminal was opened with is left, so the agent has quit. On Windows, Herdr keeps showing its last status.
pub fn only_shell(t: &Value) -> bool {
    let front = &t["foreground"];
    let name = front["name"].as_str().unwrap_or("").to_lowercase();
    front["pid"].is_u64() && front["pid"] == t["pid"] && ["powershell", "pwsh", "cmd", "bash", "zsh", "sh", "fish", "nu"].contains(&name.trim_end_matches(".exe"))
}

/// Keeps only what the page shows. A terminal without a status is a plain program, not an agent. Agents on other computers are counted but not named unless asked for.
pub fn agents(listing: &Value, others: bool, detail: impl Fn(&Value) -> Value) -> Value {
    let all: Vec<&Value> = listing["terminals"].as_array().into_iter().flatten().filter(|t| t["agent"].is_string() && t["status"].is_string() && t["state"] == "live").collect();
    let remote = |t: &Value| t["address"].as_str().is_some_and(|a| a.contains('/'));
    let hidden = all.iter().filter(|t| remote(t)).count();
    let mut spaces = std::collections::BTreeMap::new();
    let mut note = |t: &Value, more: &Value| {
        if let (Some(id), Some((name, _))) = (more["space"].as_str(), t["where"].as_str().and_then(|w| w.split_once(" / "))) {
            spaces.insert(id.to_owned(), name.to_owned());
        }
    };
    let shown: Vec<Value> = all.iter().filter(|t| others || !remote(t)).filter_map(|t| {
        let cwd = t["cwd"].as_str().unwrap_or("");
        let mut agent = json!({
            "address": t["address"], "agent": t["agent"], "status": t["status"], "where": t["where"], "name": t["name"],
            "folder": cwd.rsplit(['/', '\\']).find(|p| !p.is_empty()).unwrap_or(""), "path": cwd,
            "space": t["where"].as_str().and_then(|w| w.split(" / ").next()).unwrap_or(""),
            "computer": t["address"].as_str().and_then(|a| a.split_once('/')).map(|(m, _)| m),
        });
        // Asking another computer about each agent would be slow, so only this one's are looked at closely.
        if !remote(t) {
            let more = detail(t);
            note(t, &more);
            if more["shell"] == true {
                return None;
            }
            agent["parent"] = more["parent"].clone();
            agent["spaceId"] = more["space"].clone();
            agent["model"] = more["model"].clone();
            agent["jobs"] = more["jobs"].clone();
            agent["since"] = more["since"].clone();
        }
        Some(agent)
    }).collect();
    // A space can be open with no agent in it, so the plain terminals count too.
    for t in listing["terminals"].as_array().into_iter().flatten().filter(|t| t["state"] == "live" && t["where"].as_str().is_some_and(|w| w.contains(" / ")) && !remote(t) && !all.iter().any(|a| a["address"] == t["address"])) {
        note(t, &detail(t));
    }
    let spaces: Vec<Value> = spaces.into_iter().map(|(id, name)| json!({ "id": id, "name": name })).collect();
    json!({ "state": "ready", "spaces": spaces, "list": shown, "others": hidden, "showingOthers": others })
}

/// Who started this agent, the model on its command line, and the helpers it reports. The rest of the command line,
/// which can hold a prompt, is dropped here.
pub fn detail(terminal: &Value) -> Value {
    let t = if terminal["terminal"].is_object() { &terminal["terminal"] } else { terminal };
    let words: Vec<String> = t["argv"].as_array().into_iter().flatten().filter_map(Value::as_str)
        .flat_map(|a| a.split_whitespace().take(40).map(|w| w.trim_matches(['\'', '"']).to_owned()).collect::<Vec<_>>()).collect();
    let name = |s: &str| (!s.is_empty() && s.len() < 60 && s.chars().all(|c| c.is_ascii_alphanumeric() || "-._[]".contains(c))).then(|| s.to_owned());
    let model = words.iter().enumerate().find_map(|(i, w)| match w.as_str() {
        "--model" | "-m" => words.get(i + 1).and_then(|m| name(m)),
        w => w.strip_prefix("--model=").and_then(name),
    });
    let jobs: Vec<Value> = t["records"].as_object().into_iter().flatten()
        .filter(|(_, r)| matches!(r["state"].as_str(), Some("working" | "blocked")))
        .take(8).map(|(id, r)| json!({ "id": id, "state": r["state"], "title": r["title"] })).collect();
    json!({ "shell": only_shell(t), "parent": t["parent"], "space": t["labels"]["herdr.space"], "model": model, "jobs": jobs, "since": t["status_ms"], "created": t["created_ms"], "pid": t["foreground"]["pid"] })
}

fn tail(file: &Path, bytes: u64) -> Option<String> {
    use std::io::{Read, Seek, SeekFrom};
    let mut f = std::fs::File::open(file).ok()?;
    let size = f.metadata().ok()?.len();
    f.seek(SeekFrom::Start(size.saturating_sub(bytes))).ok()?;
    let mut out = vec![];
    f.take(bytes).read_to_end(&mut out).ok()?;
    Some(String::from_utf8_lossy(&out).into_owned())
}
fn changed(file: &Path) -> u128 {
    std::fs::metadata(file).and_then(|m| m.modified()).ok().and_then(|t| t.duration_since(std::time::UNIX_EPOCH).ok()).map_or(0, |d| d.as_millis())
}
fn newest(dir: &Path, since: u128) -> Vec<PathBuf> {
    let mut files: Vec<(u128, PathBuf)> = std::fs::read_dir(dir).into_iter().flatten().flatten().map(|e| e.path())
        .filter(|p| p.extension().is_some_and(|x| x == "jsonl")).map(|p| (changed(&p), p)).filter(|(t, _)| *t >= since).collect();
    files.sort_by(|a, b| b.cmp(a));
    files.into_iter().map(|(_, p)| p).collect()
}

fn last_model(text: &str, wanted: impl Fn(&Value) -> Option<String>) -> Option<String> {
    text.lines().rev().filter_map(|l| serde_json::from_str::<Value>(l).ok()).find_map(|v| wanted(&v))
}
fn claude_model(v: &Value) -> Option<String> {
    v["message"]["model"].as_str().filter(|m| m.starts_with("claude")).map(str::to_owned)
}
fn claude_folder(home: &Path, cwd: &str) -> PathBuf {
    let folder: String = cwd.chars().map(|c| if c.is_ascii_alphanumeric() { c } else { '-' }).collect();
    home.join(".claude").join("projects").join(folder)
}

/// Claude Code notes which session each of its processes has open, so this is right even with several in one folder.
pub fn process_model(home: &Path, pid: u64) -> Option<String> {
    let open = crate::runs::read_json(&home.join(".claude").join("sessions").join(format!("{pid}.json")))?;
    let id = open["sessionId"].as_str().filter(|s| !s.is_empty() && s.chars().all(|c| c.is_ascii_alphanumeric() || c == '-'))?;
    if open["pid"] != pid {
        return None;
    }
    last_model(&tail(&claude_folder(home, open["cwd"].as_str()?).join(format!("{id}.jsonl")), 400_000)?, claude_model)
}

/// The model an agent last used, from the session file it keeps on this computer. Takes nothing else from it.
/// Only right if this is the only agent of its kind in the folder, which the caller checks.
pub fn session_model(home: &Path, agent: &str, cwd: &str, since: u128) -> Option<String> {
    match agent {
        "claude-code" => {
            let file = newest(&claude_folder(home, cwd), since).into_iter().next()?;
            last_model(&tail(&file, 400_000)?, claude_model)
        }
        "codex" => {
            // Sessions are filed by the day they began: year/month/day.
            let mut days = vec![home.join(".codex").join("sessions")];
            for _ in 0..3 {
                days = days.iter().flat_map(|d| std::fs::read_dir(d).into_iter().flatten().flatten().map(|e| e.path())).filter(|p| p.is_dir()).collect();
                days.sort();
                days = days.split_off(days.len().saturating_sub(3));
            }
            days.iter().rev().flat_map(|d| newest(d, since)).take(8).find_map(|f| {
                last_model(&tail(&f, 400_000)?, |v| (v["type"] == "turn_context" && v["payload"]["cwd"].as_str() == Some(cwd)).then(|| v["payload"]["model"].as_str().map(str::to_owned)).flatten())
            })
        }
        _ => None,
    }
}

/// Models read from session files are kept for a while, because those files can be large.
#[derive(Default)]
pub struct Models(std::collections::HashMap<String, (Instant, Option<String>)>);

pub fn read(cache: &Path, others: bool, models: &mut Models) -> Value {
    let Some(hc) = find(cache, "hc") else { return json!({ "state": "missing" }) };
    // Asking for the list could start Herdr, so check first that it is already running.
    if !ask(&hc, &["server", "status", "--json"]).is_some_and(|s| s["pid"].is_u64()) {
        return json!({ "state": "closed" });
    }
    let Some(listing) = ask(&hc, &["ls", "--json"]) else { return json!({ "state": "closed" }) };
    let known = std::cell::RefCell::new(models);
    let alone = |kind: &Value, cwd: &Value| listing["terminals"].as_array().into_iter().flatten().filter(|t| &t["agent"] == kind && &t["cwd"] == cwd).count() == 1;
    agents(&listing, others, |listed| {
        // The kind of agent is only in the list, not in the details.
        let (address, kind, cwd) = (listed["address"].as_str().unwrap_or(""), &listed["agent"], &listed["cwd"]);
        let Some(mut d) = ask(&hc, &["get", address, "--json"]).map(|t| detail(&t)) else { return Value::Null };
        // A plain terminal is only asked for its space.
        if kind.is_string() && listed["status"].is_string() && d["model"].is_null() {
            let mut known = known.borrow_mut();
            let fresh = known.0.get(address).filter(|(at, _)| at.elapsed() < Duration::from_secs(20)).map(|(_, m)| m.clone());
            let model = fresh.unwrap_or_else(|| {
                let found = std::env::home_dir().and_then(|h| {
                    let exact = (kind == "claude-code").then(|| process_model(&h, d["pid"].as_u64()?)).flatten();
                    exact.or_else(|| alone(kind, cwd).then(|| session_model(&h, kind.as_str()?, cwd.as_str()?, d["created"].as_u64().unwrap_or(0).into())).flatten())
                });
                known.0.insert(address.to_owned(), (Instant::now(), found.clone()));
                found
            });
            d["model"] = model.into();
        }
        d
    })
}
