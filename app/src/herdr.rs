//! Lists the agents open in Herdr. Read-only: it never starts Herdr, types into a terminal or stops anything.
use serde_json::{json, Value};
use std::path::{Path, PathBuf};
use std::process::{Command, Stdio};
use std::time::{Duration, Instant};

fn find(cache: &Path) -> Option<PathBuf> {
    let name = if cfg!(windows) { "hc.exe" } else { "hc" };
    let recorded = crate::runs::read_json(&cache.join("autopilot-runner.json")).and_then(|r| r["path"].as_str().map(str::to_owned));
    let mut folders: Vec<PathBuf> = [std::env::var("PATH").ok(), recorded].into_iter().flatten().flat_map(|p| std::env::split_paths(&p).collect::<Vec<_>>()).collect();
    if let Some(local) = std::env::var_os("LOCALAPPDATA") {
        folders.push(Path::new(&local).join("Programs").join("herdr-core"));
    }
    folders.iter().filter(|f| f.is_absolute()).map(|f| f.join(name)).find(|f| f.is_file())
}

fn ask(hc: &Path, args: &[&str]) -> Option<Value> {
    let mut command = Command::new(hc);
    command.args(args).stdin(Stdio::null()).stdout(Stdio::piped()).stderr(Stdio::null());
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        command.creation_flags(0x0800_0000); // no console window
    }
    let mut child = command.spawn().ok()?;
    let mut out = child.stdout.take()?;
    let reader = std::thread::spawn(move || {
        let mut text = String::new();
        std::io::Read::read_to_string(&mut out, &mut text).ok().map(|_| text)
    });
    let end = Instant::now() + Duration::from_secs(8);
    while child.try_wait().ok()?.is_none() {
        if Instant::now() > end {
            let _ = child.kill();
            let _ = child.wait();
            return None;
        }
        std::thread::sleep(Duration::from_millis(30));
    }
    serde_json::from_str(&reader.join().ok()??).ok()
}

/// Keeps only what the page shows. Agents on other computers are counted but not named unless asked for.
pub fn agents(listing: &Value, others: bool, detail: impl Fn(&Value) -> Value) -> Value {
    let all: Vec<&Value> = listing["terminals"].as_array().into_iter().flatten().filter(|t| t["agent"].is_string() && t["state"] == "live").collect();
    let remote = |t: &Value| t["address"].as_str().is_some_and(|a| a.contains('/'));
    let hidden = all.iter().filter(|t| remote(t)).count();
    let shown: Vec<Value> = all.iter().filter(|t| others || !remote(t)).map(|t| {
        let cwd = t["cwd"].as_str().unwrap_or("");
        let mut agent = json!({
            "address": t["address"], "agent": t["agent"], "status": t["status"], "where": t["where"], "name": t["name"],
            "folder": cwd.rsplit(['/', '\\']).find(|p| !p.is_empty()).unwrap_or(""),
            "computer": t["address"].as_str().and_then(|a| a.split_once('/')).map(|(m, _)| m),
        });
        // Asking another computer about each agent would be slow, so only this one's are looked at closely.
        if !remote(t) {
            let more = detail(t);
            agent["parent"] = more["parent"].clone();
            agent["model"] = more["model"].clone();
            agent["jobs"] = more["jobs"].clone();
        }
        agent
    }).collect();
    json!({ "state": "ready", "list": shown, "others": hidden, "showingOthers": others })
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
    json!({ "parent": t["parent"], "model": model, "jobs": jobs, "created": t["created_ms"] })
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

/// The model an agent last used, from the session file it keeps on this computer. Takes nothing else from it.
/// Only right if this is the only agent of its kind in the folder, which the caller checks.
pub fn session_model(home: &Path, agent: &str, cwd: &str, since: u128) -> Option<String> {
    let last = |text: &str, wanted: &dyn Fn(&Value) -> Option<String>| text.lines().rev().filter_map(|l| serde_json::from_str::<Value>(l).ok()).find_map(|v| wanted(&v));
    match agent {
        "claude-code" => {
            let folder: String = cwd.chars().map(|c| if c.is_ascii_alphanumeric() { c } else { '-' }).collect();
            let file = newest(&home.join(".claude").join("projects").join(folder), since).into_iter().next()?;
            last(&tail(&file, 400_000)?, &|v| v["message"]["model"].as_str().filter(|m| m.starts_with("claude")).map(str::to_owned))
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
                last(&tail(&f, 400_000)?, &|v| (v["type"] == "turn_context" && v["payload"]["cwd"].as_str() == Some(cwd)).then(|| v["payload"]["model"].as_str().map(str::to_owned)).flatten())
            })
        }
        _ => None,
    }
}

/// Models read from session files are kept for a while, because those files can be large.
#[derive(Default)]
pub struct Models(std::collections::HashMap<String, (Instant, Option<String>)>);

pub fn read(cache: &Path, others: bool, models: &mut Models) -> Value {
    let Some(hc) = find(cache) else { return json!({ "state": "missing" }) };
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
        if d["model"].is_null() && alone(kind, cwd) {
            let mut known = known.borrow_mut();
            let fresh = known.0.get(address).filter(|(at, _)| at.elapsed() < Duration::from_secs(20)).map(|(_, m)| m.clone());
            let model = fresh.unwrap_or_else(|| {
                let found = std::env::home_dir().and_then(|h| session_model(&h, kind.as_str()?, cwd.as_str()?, d["created"].as_u64().unwrap_or(0).into()));
                known.0.insert(address.to_owned(), (Instant::now(), found.clone()));
                found
            });
            d["model"] = model.into();
        }
        d
    })
}
