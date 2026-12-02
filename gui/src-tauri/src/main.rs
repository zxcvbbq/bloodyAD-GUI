//! bloodyAD Studio — desktop shell.
//!
//! Tauri serves the built React UI as app assets; this process starts the
//! Python engine on 127.0.0.1:8765 and kills it when the window closes, so the
//! operator sees one app. If the engine cannot start the UI runs in demo mode.
use std::path::{Path, PathBuf};
use std::process::{Child, Command, Stdio};
use std::sync::Mutex;

use tauri::Manager;

struct Engine(Mutex<Option<Child>>);

fn main() {
    tauri::Builder::default()
        .manage(Engine(Mutex::new(None)))
        .setup(|app| {
            *app.state::<Engine>().0.lock().unwrap() = spawn_engine(app.handle());
            // If an engine is already listening on 8765 the child exits on its
            // own; the UI then talks to that instance. Nothing to clean up.
            Ok(())
        })
        .on_window_event(|window, event| {
            if let tauri::WindowEvent::Destroyed = event {
                if let Some(child) = window.state::<Engine>().0.lock().unwrap().take() {
                    let _ = Command::new("taskkill")
                        .args(["/PID", &child.id().to_string(), "/T", "/F"])
                        .output();
                }
            }
        })
        .run(tauri::generate_context!())
        .expect("bloodyAD Studio failed to start");
}

/// Find the engine: bundled resource first, then beside the binary, then the
/// dev tree. Returns None when the engine was never shipped.
fn locate_engine(app: &tauri::AppHandle) -> Option<PathBuf> {
    let mut candidates = Vec::new();
    if let Ok(res) = app.path().resource_dir() {
        candidates.push(res.join("engine").join("bloodyad_sidecar.py"));
    }
    if let Ok(exe) = std::env::current_exe() {
        if let Some(dir) = exe.parent() {
            candidates.push(dir.join("engine").join("bloodyad_sidecar.py"));
            candidates.push(dir.join("sidecar").join("bloodyad_sidecar.py"));
        }
    }
    // dev tree: <repo>/gui/src-tauri -> <repo>/sidecar
    let mut cwd = Path::new(env!("CARGO_MANIFEST_DIR")).to_path_buf();
    for _ in 0..3 {
        candidates.push(cwd.join("sidecar").join("bloodyad_sidecar.py"));
        cwd.pop();
    }
    candidates.into_iter().find(|p| p.exists())
}

fn spawn_engine(app: &tauri::AppHandle) -> Option<Child> {
    let log = |m: &str| {
        use std::io::Write;
        if let Ok(mut f) = std::fs::OpenOptions::new()
            .create(true)
            .append(true)
            .open(std::env::temp_dir().join("bloodyad-studio-engine.log"))
        {
            let _ = writeln!(f, "{m}");
        }
    };
    let Some(script) = locate_engine(app) else {
        log("locate_engine: not found");
        return None;
    };
    let py = script.parent()?.join("python.exe");
    let python = if py.exists() { py } else { PathBuf::from("python") };
    log(&format!("spawn {python:?} {script:?}"));
    let r = Command::new(&python)
        .arg(&script)
        .args(["--port", "8765", "--parent-pid", &std::process::id().to_string()])
        .stdout(Stdio::null())
        .stderr(Stdio::null())
        .spawn();
    match &r {
        Ok(c) => log(&format!("spawned pid {}", c.id())),
        Err(e) => log(&format!("spawn error: {e}")),
    }
    r.ok()
}
