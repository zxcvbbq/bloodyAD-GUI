// The release build is a windowed app: no console window opens beside it.
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

//! bloodyAD desktop shell.
//!
//! Tauri serves the built React UI as app assets; this process starts the
//! Python engine on a random loopback port and kills it when the window closes.
//! The engine's launch token stays in this process: the UI can ask for it over
//! Tauri IPC only after the shell confirms the spawned child is alive.
use std::path::{Path, PathBuf};
use std::process::{Child, Command, Stdio};
use std::sync::Mutex;
use std::thread::sleep;
use std::time::{Duration, Instant};

use tauri::Manager;

// Kept from flashing a console window when the engine and taskkill start.
#[cfg(windows)]
const CREATE_NO_WINDOW: u32 = 0x0800_0000;

struct Engine {
    child: Mutex<Option<Child>>,
    port: u16,
    token_file: PathBuf,
    token: Mutex<Option<String>>,
}

fn main() {
    tauri::Builder::default()
        .invoke_handler(tauri::generate_handler![engine_port, engine_token])
        .setup(|app| {
            let port = pick_port();
            let (child, token_file) = spawn_engine(app.handle(), port);
            let token = token_file.as_deref().and_then(read_token_file);
            app.manage(Engine {
                child: Mutex::new(child),
                port,
                token_file: token_file.unwrap_or_default(),
                token: Mutex::new(token),
            });
            Ok(())
        })
        .on_window_event(|window, event| {
            if let tauri::WindowEvent::Destroyed = event {
                let engine = window.state::<Engine>();
                if let Some(child) = engine.child.lock().unwrap().take() {
                    let mut kill = Command::new("taskkill");
                    kill.args(["/PID", &child.id().to_string(), "/T", "/F"])
                        .stdout(Stdio::null())
                        .stderr(Stdio::null());
                    #[cfg(windows)]
                    {
                        use std::os::windows::process::CommandExt;
                        kill.creation_flags(CREATE_NO_WINDOW);
                    }
                    let _ = kill.output();
                }
                let _ = std::fs::remove_file(&engine.token_file);
                *engine.token.lock().unwrap() = None;
            }
        })
        .run(tauri::generate_context!())
        .unwrap_or_else(|e| {
            // The windowed build has no console, so a failure to open the
            // window (often a missing WebView2 runtime) must be shown directly.
            fatal(&format!(
                "bloodyAD could not start.\n\n{e}\n\n\
                 If the Microsoft Edge WebView2 runtime is missing, install it from Microsoft."
            ));
        });
}

#[cfg(windows)]
fn fatal(message: &str) {
    use std::os::windows::ffi::OsStrExt;
    let wide: Vec<u16> = std::ffi::OsStr::new(message)
        .encode_wide()
        .chain(std::iter::once(0))
        .collect();
    let caption: Vec<u16> = std::ffi::OsStr::new("bloodyAD")
        .encode_wide()
        .chain(std::iter::once(0))
        .collect();
    unsafe {
        // MB_OK | MB_ICONERROR
        ctypes_message_box(0, wide.as_ptr(), caption.as_ptr(), 0x10);
    }
}

#[cfg(windows)]
extern "system" {
    #[link_name = "MessageBoxW"]
    fn ctypes_message_box(hwnd: isize, text: *const u16, caption: *const u16, kind: u32) -> i32;
}

#[cfg(not(windows))]
fn fatal(message: &str) {
    eprintln!("{message}");
}

#[tauri::command]
fn engine_port(engine: tauri::State<Engine>) -> u16 {
    engine.port
}

#[tauri::command]
fn engine_token(engine: tauri::State<Engine>) -> Option<String> {
    let mut guard = engine.token.lock().unwrap();
    let token = guard.clone()?;
    // Serving the token only while the spawned child is alive keeps a reused
    // port from passing for this launch.
    let alive = engine
        .child
        .lock()
        .unwrap()
        .as_mut()
        .map(|child| matches!(child.try_wait(), Ok(None)))
        .unwrap_or(false);
    if alive {
        Some(token)
    } else {
        *guard = None;
        None
    }
}

fn read_token_file(path: &Path) -> Option<String> {
    // The engine writes the token after binding; wait briefly for it.
    let deadline = Instant::now() + Duration::from_secs(15);
    while Instant::now() < deadline {
        if let Ok(text) = std::fs::read_to_string(path) {
            let token = text.trim().to_string();
            if !token.is_empty() {
                return Some(token);
            }
        }
        sleep(Duration::from_millis(150));
    }
    None
}

/// Ask the OS for an unused loopback port. The engine binds only 127.0.0.1.
fn pick_port() -> u16 {
    std::net::TcpListener::bind("127.0.0.1:0")
        .and_then(|l| l.local_addr())
        .map(|a| a.port())
        .unwrap_or(8765)
}

/// Find the engine: beside the binary, then the dev tree. There is no PATH
/// fallback; a packaged app must ship its own engine.
fn locate_engine(app: &tauri::AppHandle) -> Option<PathBuf> {
    let mut candidates = Vec::new();
    if let Ok(exe) = std::env::current_exe() {
        if let Some(dir) = exe.parent() {
            candidates.push(dir.join("engine").join("bloodyad_sidecar.py"));
            candidates.push(dir.join("engine").join("bloodyad_sidecar.exe"));
            candidates.push(dir.join("sidecar").join("bloodyad_sidecar.py"));
        }
    }
    if let Ok(res) = app.path().resource_dir() {
        candidates.push(res.join("engine").join("bloodyad_sidecar.py"));
    }
    // dev tree: <repo>/gui/src-tauri -> <repo>/sidecar
    let mut cwd = Path::new(env!("CARGO_MANIFEST_DIR")).to_path_buf();
    for _ in 0..3 {
        candidates.push(cwd.join("sidecar").join("bloodyad_sidecar.py"));
        cwd.pop();
    }
    candidates.into_iter().find(|p| p.exists())
}

fn spawn_engine(app: &tauri::AppHandle, port: u16) -> (Option<Child>, Option<PathBuf>) {
    let log = |m: &str| {
        use std::io::Write;
        if let Ok(mut f) = std::fs::OpenOptions::new()
            .create(true)
            .append(true)
            .open(std::env::temp_dir().join("bloodyad-engine.log"))
        {
            let _ = writeln!(f, "{m}");
        }
    };
    let Some(engine) = locate_engine(app) else {
        log("locate_engine: not found");
        return (None, None);
    };
    let Some(data_dir) = app.path().app_local_data_dir().ok() else {
        log("no local data dir");
        return (None, None);
    };
    let _ = std::fs::create_dir_all(&data_dir);
    let token_file = data_dir.join(format!("engine-{port}.token"));
    let _ = std::fs::remove_file(&token_file);

    // A shipped engine directory carries its own interpreter. Development
    // falls back to the project virtualenv.
    let mut child = None;
    let dir = engine.parent().unwrap_or(Path::new("."));
    let mut candidates: Vec<PathBuf> = Vec::new();
    if engine.extension().and_then(|e| e.to_str()) == Some("exe") {
        candidates.push(engine.clone());
    } else {
        candidates.push(dir.join("python.exe"));
        candidates.push(dir.join("python").join("python.exe"));
        candidates.push(dir.join("runtime").join("python.exe"));
        candidates.push(dir.join(".venv").join("Scripts").join("python.exe"));
    }

    for python in candidates {
        if !python.exists() {
            continue;
        }
        let mut cmd = Command::new(&python);
        if engine.extension().and_then(|e| e.to_str()) != Some("exe") {
            cmd.arg(&engine);
        }
        log(&format!("spawn {python:?} --port {port}"));
        cmd.args([
            "--port",
            &port.to_string(),
            "--parent-pid",
            &std::process::id().to_string(),
            "--token-file",
            &token_file.to_string_lossy(),
        ])
        .current_dir(dir)
        .env_clear()
        .env("SYSTEMROOT", std::env::var("SYSTEMROOT").unwrap_or_default())
        .env("PATH", dir)
        .stdout(Stdio::null())
        .stderr(Stdio::null());
        // python.exe is a console program; without this flag Windows opens a
        // console window for the engine beside the app.
        #[cfg(windows)]
        {
            use std::os::windows::process::CommandExt;
            cmd.creation_flags(CREATE_NO_WINDOW);
        }
        let result = cmd.spawn();
        match result {
            Ok(c) => {
                log(&format!("spawned pid {}", c.id()));
                child = Some(c);
                break;
            }
            Err(e) => log(&format!("spawn error: {e}")),
        }
    }
    if child.is_none() {
        log("no interpreter found beside the engine");
        return (None, None);
    }
    (child, Some(token_file))
}
