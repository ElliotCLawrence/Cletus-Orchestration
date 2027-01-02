#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]
mod herdr;
mod notices;
mod runs;
mod usage;

use notices::Mood;
use serde_json::{json, Value};
use std::path::PathBuf;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Mutex;
use std::time::{Duration, Instant};
use tauri::image::Image;
use tauri::menu::{Menu, MenuItem};
use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};
use tauri::{AppHandle, Manager, State, WindowEvent};
use tauri_plugin_notification::NotificationExt;

struct Shared {
    runs: runs::Runs,
    agents: Mutex<Value>,
    usage: Mutex<Value>,
    refresh: Mutex<Vec<&'static str>>, // platforms you asked to check now, until they have been
    others: AtomicBool,
    shown: AtomicBool,
    cache: PathBuf,
}

/// The page is drawn, so the window can appear. Only once: after that, you decide.
#[tauri::command]
fn ready(app: AppHandle, shared: State<'_, Shared>) {
    if !shared.shown.swap(true, Ordering::Relaxed) {
        show(&app);
    }
}
#[tauri::command]
fn theme(window: tauri::WebviewWindow, value: &str) {
    let _ = window.set_theme(match value {
        "light" => Some(tauri::Theme::Light),
        "dark" => Some(tauri::Theme::Dark),
        _ => None,
    });
}
#[tauri::command(async)]
fn data(shared: State<'_, Shared>, others: bool) -> Value {
    shared.others.store(others, Ordering::Relaxed);
    let agents = shared.agents.lock().unwrap_or_else(|e| e.into_inner()).clone();
    // Read first: a platform leaves this list only after its new numbers are in place.
    let checking = shared.refresh.lock().unwrap_or_else(|e| e.into_inner()).clone();
    let usage = shared.usage.lock().unwrap_or_else(|e| e.into_inner()).clone();
    let projects = runs::read_json(&shared.cache.join("cletus-projects.json")).filter(Value::is_array).unwrap_or(json!([]));
    json!({ "runs": shared.runs.read(), "projects": projects, "agents": agents, "usage": usage, "checking": checking })
}
/// The usage thread does the work, so that two looks never run at once.
#[tauri::command]
fn refresh_usage(shared: State<'_, Shared>, hosts: Vec<String>) {
    let mut queue = shared.refresh.lock().unwrap_or_else(|e| e.into_inner());
    for host in usage::known_hosts(&hosts) {
        if !queue.contains(&host) {
            queue.push(host);
        }
    }
}
#[tauri::command(async)]
fn act(shared: State<'_, Shared>, request: Value) -> Result<(), String> {
    shared.runs.act(&request)
}
#[tauri::command(async)]
fn herdr_act(shared: State<'_, Shared>, address: String, action: String, value: Option<String>, seen: Option<String>) -> Result<Value, String> {
    herdr::act(&shared.cache, &address, &action, value.as_deref().unwrap_or(""), seen.as_deref().unwrap_or(""))
}

fn seen(app: &AppHandle) -> bool {
    app.get_webview_window("main").is_some_and(|w| w.is_visible().unwrap_or(false) && !w.is_minimized().unwrap_or(false))
}
fn clock() -> u64 {
    std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).map_or(0, |d| d.as_millis() as u64)
}

fn show(app: &AppHandle) {
    if let Some(w) = app.get_webview_window("main") {
        let _ = w.show();
        let _ = w.unminimize();
        let _ = w.set_focus();
    }
}

/// A ring when idle, a dot in a ring while working, a solid disc with a bar when it needs you: shape as well as colour.
fn tray_image(mood: Mood) -> Image<'static> {
    const N: i32 = 32;
    let color = match mood {
        Mood::Idle => [150, 150, 150],
        Mood::Working => [51, 140, 237],
        Mood::NeedsYou => [251, 179, 21],
    };
    let mut pixels = Vec::with_capacity((N * N * 4) as usize);
    for y in 0..N {
        for x in 0..N {
            let (dx, dy) = (x as f32 - 15.5, y as f32 - 15.5);
            let r = (dx * dx + dy * dy).sqrt();
            let edge = |limit: f32| (limit + 0.5 - r).clamp(0.0, 1.0);
            let ring = edge(14.5) * (1.0 - edge(10.0));
            let bar = dx.abs() < 2.2 && ((-8.5..2.5).contains(&dy) || (5.0..9.0).contains(&dy));
            let (alpha, dark) = match mood {
                Mood::Idle => (ring, false),
                Mood::Working => (ring.max(edge(5.5)), false),
                Mood::NeedsYou => (edge(14.5), bar),
            };
            pixels.extend(if dark { [20, 20, 20] } else { color });
            pixels.push((alpha * 255.0) as u8);
        }
    }
    Image::new_owned(pixels, N as u32, N as u32)
}

/// Tells the skill where this app is, so that a run opens it instead of a browser tab.
fn register(cache: &std::path::Path) {
    if cfg!(debug_assertions) {
        return;
    }
    if let Ok(exe) = std::env::current_exe() {
        // An AppImage runs from a temporary folder; its real path is in APPIMAGE.
        let exe = std::env::var_os("APPIMAGE").map_or(exe, PathBuf::from);
        let _ = std::fs::create_dir_all(cache);
        let _ = std::fs::write(cache.join("autopilot-app.json"), json!({ "exe": exe, "pid": std::process::id() }).to_string());
    }
}

fn main() {
    let cache = std::env::home_dir().expect("a home folder").join(".cache").join("herdr-orchestration");
    let shared = Shared { runs: runs::Runs::new(cache.clone()), agents: Mutex::new(json!({ "state": "loading" })), usage: Mutex::new(json!({})), refresh: Mutex::default(), others: AtomicBool::new(false), shown: AtomicBool::new(false), cache: cache.clone() };
    tauri::Builder::default()
        .plugin(tauri_plugin_single_instance::init(|app, _, _| show(app)))
        .plugin(tauri_plugin_notification::init())
        .manage(shared)
        .invoke_handler(tauri::generate_handler![ready, theme, data, act, herdr_act, refresh_usage])
        .setup(move |app| {
            let status = MenuItem::with_id(app, "status", "Nothing running", false, None::<&str>)?;
            let open = MenuItem::with_id(app, "open", "Open Cletus Orchestration", true, None::<&str>)?;
            let quit = MenuItem::with_id(app, "quit", "Quit (runs keep going)", true, None::<&str>)?;
            let tray = TrayIconBuilder::with_id("main")
                .icon(tray_image(Mood::Idle))
                .tooltip("Cletus Orchestration: nothing running")
                .menu(&Menu::with_items(app, &[&status, &open, &quit])?)
                .show_menu_on_left_click(false)
                .on_menu_event(|app, e| match e.id().as_ref() {
                    "open" => show(app),
                    "quit" => app.exit(0),
                    _ => {}
                })
                .on_tray_icon_event(|tray, e| {
                    if let TrayIconEvent::Click { button: MouseButton::Left, button_state: MouseButtonState::Up, .. } = e {
                        show(tray.app_handle());
                    }
                })
                .build(app)?;

            // If the page has trouble, show the window anyway.
            let handle = app.handle().clone();
            std::thread::spawn(move || {
                std::thread::sleep(Duration::from_secs(5));
                ready(handle.clone(), handle.state::<Shared>());
            });

            let handle = app.handle().clone();
            let home = cache.clone();
            std::thread::spawn(move || {
                let mut watcher = notices::Watcher::default();
                let mut last = String::new();
                let mut registered: Option<Instant> = None;
                loop {
                    // Written again now and then, because its age shows that the app is running.
                    if registered.is_none_or(|t| t.elapsed() > Duration::from_secs(30)) {
                        register(&home);
                        registered = Some(Instant::now());
                    }
                    let runs = &handle.state::<Shared>().runs;
                    runs.follow_up();
                    let now = runs.read();
                    for n in watcher.look(&now) {
                        let _ = handle.notification().builder().title(n.title).body(n.body).show();
                    }
                    let (mood, words) = notices::mood(&now, &handle.state::<Shared>().agents.lock().unwrap_or_else(|e| e.into_inner()));
                    if words != last {
                        let _ = tray.set_icon(Some(tray_image(mood)));
                        let _ = tray.set_tooltip(Some(format!("Cletus Orchestration: {words}")));
                        let _ = status.set_text(&words);
                        last = words;
                    }
                    std::thread::sleep(Duration::from_secs(2));
                }
            });

            let handle = app.handle().clone();
            let folder = cache.clone();
            std::thread::spawn(move || {
                let (mut usage, read) = (usage::Usage::default(), usage::reader(&folder));
                loop {
                    // Only while you can see it.
                    if seen(&handle) {
                        let shared = handle.state::<Shared>();
                        let agents = shared.agents.lock().unwrap_or_else(|e| e.into_inner()).clone();
                        let asked = shared.refresh.lock().unwrap_or_else(|e| e.into_inner()).first().copied();
                        let found = usage.look(&usage::in_use(&shared.runs.read(), &agents), asked, clock(), &read);
                        *shared.usage.lock().unwrap_or_else(|e| e.into_inner()) = found;
                        let mut queue = shared.refresh.lock().unwrap_or_else(|e| e.into_inner());
                        queue.retain(|h| Some(*h) != asked);
                        if !queue.is_empty() {
                            continue;
                        }
                    }
                    std::thread::sleep(Duration::from_secs(2));
                }
            });

            let handle = app.handle().clone();
            std::thread::spawn(move || {
                let mut models = herdr::Models::default();
                let mut watcher = notices::AgentWatcher::default();
                let mut last: Option<Instant> = None;
                loop {
                    // Looks less often while the window is hidden, only to tell you when an agent gets stuck.
                    if seen(&handle) || last.is_none_or(|t| t.elapsed() > Duration::from_secs(15)) {
                        let shared = handle.state::<Shared>();
                        let found = herdr::read(&cache, shared.others.load(Ordering::Relaxed), &mut models);
                        for n in watcher.look(&found, clock()) {
                            let _ = handle.notification().builder().title(n.title).body(n.body).show();
                        }
                        *shared.agents.lock().unwrap_or_else(|e| e.into_inner()) = found;
                        last = Some(Instant::now());
                    }
                    std::thread::sleep(Duration::from_secs(3));
                }
            });
            Ok(())
        })
        .on_window_event(|window, event| {
            // Closing the window keeps the tray icon and notifications.
            if let WindowEvent::CloseRequested { api, .. } = event {
                api.prevent_close();
                let _ = window.hide();
            }
        })
        .run(tauri::generate_context!())
        .expect("start Cletus Orchestration");
}

#[cfg(test)]
mod tests;
