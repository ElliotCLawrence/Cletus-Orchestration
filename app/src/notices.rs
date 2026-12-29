//! Decides what is worth a desktop notification, and what the tray icon shows.
use crate::runs::{active, tasks, text};
use serde_json::Value;
use std::collections::{HashMap, HashSet};

#[derive(Debug, PartialEq)]
pub struct Notice {
    pub title: String,
    pub body: String,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Mood {
    Idle,
    Working,
    NeedsYou,
}

fn parked(run: &Value) -> impl Iterator<Item = &Value> {
    tasks(run).iter().filter(|t| t["status"] == "parked")
}

/// Old finished runs do not keep the tray icon amber: only the newest run of each project counts.
pub fn mood(runs: &[Value]) -> (Mood, String) {
    let mut seen = HashSet::new();
    let current: Vec<&Value> = runs.iter().filter(|r| seen.insert(text(r, "folder"))).collect();
    let working = runs.iter().filter(|r| active(r)).count();
    let waiting: usize = current.iter().map(|r| parked(r).count()).sum();
    let plural = |n: usize, word: &str| format!("{n} {word}{}", if n == 1 { "" } else { "s" });
    match (working, waiting) {
        (0, 0) => (Mood::Idle, "Nothing running".into()),
        (w, 0) => (Mood::Working, format!("{} active", plural(w, "run"))),
        (0, n) => (Mood::NeedsYou, format!("{} for you to look at", plural(n, "task"))),
        (w, n) => (Mood::NeedsYou, format!("{} for you to look at, {} active", plural(n, "task"), plural(w, "run"))),
    }
}

#[derive(Default)]
pub struct Watcher {
    seen: Option<HashMap<String, (String, HashSet<String>)>>,
}

impl Watcher {
    /// Compares with the last look. Says nothing the first time, so opening the app does not repeat old news.
    pub fn look(&mut self, runs: &[Value]) -> Vec<Notice> {
        let mut now = HashMap::new();
        let mut notices = vec![];
        for run in runs {
            let status = &run["status"];
            let state = if run["interrupted"] == true { "interrupted" } else { text(status, "state") }.to_owned();
            let stuck: HashSet<String> = parked(run).map(|t| text(t, "id").to_owned()).collect();
            let name = text(run, "name");
            if let Some(before) = &self.seen {
                let old = before.get(text(run, "id"));
                for t in parked(run).filter(|t| !old.is_some_and(|(_, s)| s.contains(text(t, "id")))) {
                    let reason = text(t, "reason").trim_start_matches(|c: char| !c.is_alphanumeric());
                    let reason = reason.strip_prefix("BLOCKED").unwrap_or(reason).trim_start_matches(|c: char| !c.is_alphanumeric());
                    notices.push(Notice { title: format!("Needs you: {}", text(t, "title")), body: short(reason) });
                }
                if old.is_none_or(|(s, _)| *s != state) {
                    let passed = tasks(run).iter().filter(|t| t["status"] == "passed").count();
                    let reason = text(status, "reason");
                    let own = reason.contains("from the progress page"); // you pressed the button, so no need to tell you
                    let title = match state.as_str() {
                        "finished" => Some(format!("{name} finished")),
                        "paused" if !own => Some(format!("{name} paused")),
                        "stopped" if !own => Some(format!("{name} stopped")),
                        "interrupted" => Some(format!("{name} is not responding")),
                        _ => None,
                    };
                    if let Some(title) = title {
                        let body = if matches!(state.as_str(), "paused" | "stopped") && !reason.is_empty() { short(reason) } else { format!("{passed} of {} tasks passed", tasks(run).len()) };
                        notices.push(Notice { title, body });
                    }
                }
            }
            now.insert(text(run, "id").to_owned(), (state, stuck));
        }
        self.seen = Some(now);
        notices
    }
}

fn short(s: &str) -> String {
    let line = s.split_whitespace().collect::<Vec<_>>().join(" ");
    if line.chars().count() <= 180 { line } else { line.chars().take(179).collect::<String>() + "…" }
}
