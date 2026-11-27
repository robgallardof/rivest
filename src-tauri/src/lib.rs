mod application;
mod domain;
mod infrastructure;

use domain::{HttpRequest, HttpResponse};
use infrastructure::ReqwestTransport;
use std::{collections::HashMap, sync::Mutex};
use tauri::State;
use tokio::sync::oneshot;

#[derive(Default)]
struct Requests(Mutex<HashMap<String, oneshot::Sender<()>>>);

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

pub fn run() {
    let client = reqwest::Client::builder()
        .redirect(reqwest::redirect::Policy::limited(10))
        .build()
        .expect("HTTP client initialization failed");
    tauri::Builder::default()
        .manage(ReqwestTransport(client))
        .manage(Requests::default())
        .invoke_handler(tauri::generate_handler![send_request, cancel_request])
        .run(tauri::generate_context!())
        .expect("Rivet failed to start");
}
