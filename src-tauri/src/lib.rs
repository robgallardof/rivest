mod application;
mod domain;
mod infrastructure;

use domain::{HttpRequest, HttpResponse, UpdaterCapabilities};
use infrastructure::{GitHubUpdater, ReqwestTransport};
use std::{
    collections::HashMap,
    sync::{
        atomic::{AtomicBool, Ordering},
        Mutex,
    },
    time::Duration,
};
use tauri::{Emitter, State};
use tokio::sync::oneshot;

#[derive(Default)]
struct Requests(Mutex<HashMap<String, oneshot::Sender<()>>>);

#[derive(Default)]
struct Updating(AtomicBool);

#[tauri::command]
async fn send_request(
    id: String,
    request: HttpRequest,
    transport: State<'_, ReqwestTransport>,
    requests: State<'_, Requests>,
) -> Result<HttpResponse, String> {
    let (tx, rx) = oneshot::channel();
    requests
        .0
        .lock()
        .map_err(|_| "Request state unavailable")?
        .insert(id.clone(), tx);
    let result = tokio::select! {
        result=application::send_request(transport.inner(),request)=>result,
        _=rx=>Err("Request cancelled".into()),
    };
    if let Ok(mut pending) = requests.0.lock() {
        pending.remove(&id);
    }
    result
}

#[tauri::command]
fn cancel_request(id: String, requests: State<'_, Requests>) -> Result<(), String> {
    if let Some(sender) = requests
        .0
        .lock()
        .map_err(|_| "Request state unavailable")?
        .remove(&id)
    {
        let _ = sender.send(());
    }
    Ok(())
}

#[tauri::command]
fn updater_capabilities(updater: State<'_, GitHubUpdater>) -> UpdaterCapabilities {
    domain::AppUpdater::capabilities(updater.inner())
}

#[tauri::command]
async fn install_update(
    app: tauri::AppHandle,
    updater: State<'_, GitHubUpdater>,
    updating: State<'_, Updating>,
) -> Result<String, String> {
    if updating.0.swap(true, Ordering::SeqCst) {
        return Err("An update is already in progress.".into());
    }
    let app_for_progress = app.clone();
    let result = application::install_update(
        updater.inner(),
        env!("CARGO_PKG_VERSION"),
        &move |progress| {
            let _ = app_for_progress.emit("rivest-update-progress", progress);
        },
    )
    .await;
    if result.is_err() {
        updating.0.store(false, Ordering::SeqCst);
        return result;
    }
    let app_for_exit = app.clone();
    tauri::async_runtime::spawn(async move {
        tokio::time::sleep(Duration::from_millis(350)).await;
        app_for_exit.exit(0);
    });
    result
}

#[derive(serde::Deserialize)]
#[serde(rename_all = "camelCase")]
enum PublicPage {
    Releases,
    Issues,
    Website,
}

#[tauri::command]
fn open_public_page(page: PublicPage) -> Result<(), String> {
    let url = match page {
        PublicPage::Releases => "https://github.com/robgallardof/rivest/releases/latest",
        PublicPage::Issues => "https://github.com/robgallardof/rivest/issues",
        PublicPage::Website => "https://robertogallardo.dev/",
    };
    #[cfg(target_os = "windows")]
    let launcher = std::path::PathBuf::from(
        std::env::var_os("SystemRoot").ok_or("Windows system directory unavailable")?,
    )
    .join("explorer.exe");
    #[cfg(target_os = "macos")]
    let launcher = "/usr/bin/open";
    #[cfg(not(any(target_os = "windows", target_os = "macos")))]
    let launcher = "/usr/bin/xdg-open";
    std::process::Command::new(launcher)
        .arg(url)
        .spawn()
        .map(|_| ())
        .map_err(|_| "Could not open the system browser".into())
}

pub fn run() {
    let client = reqwest::Client::builder()
        .redirect(reqwest::redirect::Policy::limited(10))
        .build()
        .expect("HTTP client initialization failed");
    tauri::Builder::default()
        .manage(ReqwestTransport(client.clone()))
        .manage(GitHubUpdater(client))
        .manage(Requests::default())
        .manage(Updating::default())
        .invoke_handler(tauri::generate_handler![
            send_request,
            cancel_request,
            updater_capabilities,
            install_update,
            open_public_page
        ])
        .run(tauri::generate_context!())
        .expect("Rivest failed to start");
}
