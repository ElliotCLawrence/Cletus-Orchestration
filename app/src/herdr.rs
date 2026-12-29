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
pub fn agents(listing: &Value, others: bool) -> Value {
    let all: Vec<&Value> = listing["terminals"].as_array().into_iter().flatten().filter(|t| t["agent"].is_string() && t["state"] == "live").collect();
    let remote = |t: &Value| t["address"].as_str().is_some_and(|a| a.contains('/'));
    let hidden = all.iter().filter(|t| remote(t)).count();
    let shown: Vec<Value> = all.iter().filter(|t| others || !remote(t)).map(|t| {
        let cwd = t["cwd"].as_str().unwrap_or("");
        json!({
            "address": t["address"], "agent": t["agent"], "status": t["status"], "where": t["where"],
            "folder": cwd.rsplit(['/', '\\']).find(|p| !p.is_empty()).unwrap_or(""),
            "computer": t["address"].as_str().and_then(|a| a.split_once('/')).map(|(m, _)| m),
        })
    }).collect();
    json!({ "state": "ready", "list": shown, "others": hidden, "showingOthers": others })
}

pub fn read(cache: &Path, others: bool) -> Value {
    let Some(hc) = find(cache) else { return json!({ "state": "missing" }) };
    // Asking for the list could start Herdr, so check first that it is already running.
    if !ask(&hc, &["server", "status", "--json"]).is_some_and(|s| s["pid"].is_u64()) {
        return json!({ "state": "closed" });
    }
    ask(&hc, &["ls", "--json"]).map_or(json!({ "state": "closed" }), |l| agents(&l, others))
}
