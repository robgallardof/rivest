#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use std::{
    ffi::OsString,
    fs,
    io::Write,
    os::windows::process::CommandExt,
    process::Command,
    sync::atomic::{AtomicBool, Ordering},
    time::{SystemTime, UNIX_EPOCH},
};

static INSTALLING: AtomicBool = AtomicBool::new(false);
static PAYLOAD: &[u8] = include_bytes!(env!("RIVET_INSTALLER_PAYLOAD"));

#[tauri::command]
fn version() -> &'static str {
    env!("CARGO_PKG_VERSION")
}

#[tauri::command]
async fn install() -> Result<(), String> {
    if INSTALLING.swap(true, Ordering::SeqCst) {
        return Err("Installation is already running.".into());
    }
    let result = tauri::async_runtime::spawn_blocking(|| run_installer(&[])).await;
    INSTALLING.store(false, Ordering::SeqCst);
    result.map_err(|error| error.to_string())?
}

fn run_installer(arguments: &[OsString]) -> Result<(), String> {
    let nonce = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map_err(|error| error.to_string())?
        .as_nanos();
    let directory =
        std::env::temp_dir().join(format!("rivet-setup-{}-{nonce}", std::process::id()));
    fs::create_dir(&directory).map_err(|error| error.to_string())?;
    let payload = directory.join("rivet-payload.exe");
    let result = (|| {
        let mut file = fs::OpenOptions::new()
            .write(true)
            .create_new(true)
            .open(&payload)
            .map_err(|error| error.to_string())?;
        file.write_all(PAYLOAD).map_err(|error| error.to_string())?;
        drop(file);
        let status = Command::new(&payload)
            .arg("/S")
            .args(arguments)
            .creation_flags(0x08000000)
            .status()
            .map_err(|error| error.to_string())?;
        if !status.success() {
            return Err(format!(
                "Installation failed with exit code {}.",
                status
                    .code()
                    .map_or_else(|| "unknown".into(), |code| code.to_string())
            ));
        }
        Ok(())
    })();
    let _ = fs::remove_file(&payload);
    let _ = fs::remove_dir(&directory);
    result
}

fn main() {
    let mut arguments = std::env::args_os().skip(1);
    if arguments.next().as_deref() == Some(std::ffi::OsStr::new("/S")) {
        let forwarded: Vec<_> = arguments.collect();
        if forwarded.iter().any(|argument| {
            let argument = argument.to_string_lossy();
            argument != "/UPDATE" && argument != "/NS" && !argument.starts_with("/D=")
        }) || run_installer(&forwarded).is_err()
        {
            std::process::exit(1);
        }
        return;
    }
    tauri::Builder::default()
        .invoke_handler(tauri::generate_handler![install, version])
        .run(tauri::generate_context!())
        .expect("Unable to start the Rivet installer");
}
