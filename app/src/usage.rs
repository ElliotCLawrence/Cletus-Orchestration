//! Reads how much of each subscription is used, for the platforms in use. Uses the skill's own reader and no tokens.
use crate::{herdr, runs};
use serde_json::{json, Map, Value};
use std::collections::HashMap;
use std::path::{Path, PathBuf};
use std::time::{Duration, Instant};

const READER: &str = include_str!("../../.agents/skills/cletus-orchestration-efficient/scripts/usage.mjs");
const EVERY: Duration = Duration::from_secs(5 * 60);

/// The platforms named by the page, if they are ones this app can read.
pub fn known_hosts(names: &[String]) -> Vec<&'static str> {
    ["codex", "claude", "agy"].into_iter().filter(|h| names.iter().any(|n| n == h)).collect()
}

/// The platforms of the agents open on this computer and of the runs under way.
pub fn in_use(runs: &[Value], agents: &Value) -> Vec<&'static str> {
    let open = |kind: &str| agents["list"].as_array().into_iter().flatten().any(|a| a["agent"] == kind && a["computer"].is_null());
    let running = |host: &str| runs.iter().filter(|r| runs::active(r)).any(|r| r["status"]["platforms"][host].is_object());
    [("codex", "codex"), ("claude", "claude-code"), ("agy", "antigravity")].into_iter().filter(|(host, kind)| open(kind) || running(host)).map(|(host, _)| host).collect()
}

fn ask(cache: &Path, script: &Path, host: &str) -> Value {
    let Some(node) = herdr::find(cache, "node") else { return Value::Null };
    let mut command = herdr::prepare(&node, &[]);
    command.arg(script).args(["--json", host]).current_dir(std::env::temp_dir());
    // Tools such as claude may only be on the PATH that the last run was started with.
    if let Some(path) = runs::read_json(&cache.join("autopilot-runner.json")).and_then(|r| r["path"].as_str().map(str::to_owned)) {
        let own = std::env::var_os("PATH").unwrap_or_default();
        if let Ok(both) = std::env::join_paths(std::env::split_paths(&own).chain(std::env::split_paths(&path)).collect::<Vec<PathBuf>>()) {
            command.env("PATH", both);
        }
    }
    herdr::finish(command, 45).ok().and_then(|out| serde_json::from_str::<Value>(out.trim()).ok()).map_or(Value::Null, |v| v[host].clone())
}

#[derive(Default)]
pub struct Usage {
    known: HashMap<&'static str, (Instant, Value)>,
    asked: Vec<&'static str>, // stay on the page after you refreshed them, even when not in use
}
impl Usage {
    /// Asks again only when an answer is five minutes old, and asks one platform at a time so the others need not wait for it. A failed look keeps the last good numbers, with their age.
    /// `asked` is a platform you chose to refresh, which is read at once.
    pub fn look(&mut self, wanted: &[&'static str], asked: Option<&'static str>, now: u64, read: impl Fn(&str) -> Value) -> Value {
        if let Some(host) = asked.filter(|h| !self.asked.contains(h)) {
            self.asked.push(host);
        }
        if let Some(host) = asked.or_else(|| wanted.iter().copied().find(|h| self.known.get(h).is_none_or(|(at, _)| at.elapsed() >= EVERY))) {
            let windows = read(host);
            let old = self.known.remove(&host).map(|(_, v)| v);
            let value = if windows.is_array() {
                json!({ "windows": windows, "checkedAt": now })
            } else {
                let mut kept = old.unwrap_or(json!({ "windows": null, "checkedAt": now }));
                kept["missed"] = now.into();
                kept
            };
            self.known.insert(host, (Instant::now(), value));
        }
        Value::Object(wanted.iter().chain(self.asked.iter().filter(|h| !wanted.contains(h))).filter_map(|h| Some((h.to_string(), self.known.get(h)?.1.clone()))).collect::<Map<_, _>>())
    }
}

/// Writes the reader out once, since Node has to run it from a file.
pub fn reader(cache: &Path) -> impl Fn(&str) -> Value {
    let (cache, script) = (cache.to_owned(), cache.join("app-usage.mjs"));
    move |host| {
        let _ = std::fs::create_dir_all(&cache);
        if std::fs::read_to_string(&script).ok().as_deref() != Some(READER) && std::fs::write(&script, READER).is_err() {
            return Value::Null;
        }
        ask(&cache, &script, host)
    }
}
