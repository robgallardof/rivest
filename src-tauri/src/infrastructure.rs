#[cfg(target_os = "windows")]
use crate::domain::is_msix_executable_path;
use crate::domain::{
    is_trusted_github_download_url, AppUpdater, Distribution, HttpRequest, HttpResponse,
    HttpTransport, UpdateManifest, UpdateProgress, UpdaterCapabilities, LATEST_RELEASE_API_URL,
    MAX_UPDATE_BYTES,
};
use sha2::{Digest, Sha256};
use std::{
    error::Error,
    fs,
    io::{Error as IoError, ErrorKind, Write},
    path::Path,
    time::{Duration, Instant, SystemTime, UNIX_EPOCH},
};

fn custom_ca_client(pem: &str) -> Result<reqwest::Client, String> {
    let certificates = reqwest::Certificate::from_pem_bundle(pem.as_bytes())
        .map_err(|_| "Invalid custom CA PEM: select a public certificate in PEM format")?;
    if certificates.is_empty() || !pem.contains("-----END CERTIFICATE-----") {
        return Err("Custom CA PEM does not contain a complete certificate".into());
    }
    reqwest::Client::builder()
        .https_only(true)
        // Do not carry custom trust to a different origin via redirect.
        .redirect(reqwest::redirect::Policy::none())
        .tls_certs_only(certificates)
        .build()
        .map_err(|_| "Invalid custom CA PEM: unable to load the supplied trust roots".into())
}

fn safe_transport_message(error: reqwest::Error) -> String {
    let error = error.without_url();
    if error.is_timeout() {
        return "Request timed out".into();
    }
    if error.is_redirect() {
        return "Redirect failed: check for a redirect loop or invalid location".into();
    }
    if error.is_builder() {
        return "Cannot build request: check the method, URL, and headers".into();
    }
    // The source chain is only used for classification; never expose its raw values.
    let mut source = error.source();
    while let Some(cause) = source {
        if let Some(io) = cause.downcast_ref::<IoError>() {
            if io.kind() == ErrorKind::ConnectionRefused {
                return "Connection refused: check that the server is running and the port is correct".into();
            }
        }
        let reason = cause.to_string().to_ascii_lowercase();
        if reason.contains("certificate") || reason.contains("tls") {
            return "HTTPS certificate or TLS handshake failed: check the server name, certificate expiry, and trusted CA".into();
        }
        if reason.contains("dns error")
            || reason.contains("name resolution")
            || reason.contains("failed to lookup address")
            || reason.contains("no such host")
        {
            return "DNS lookup failed: check the hostname and network connection".into();
        }
        source = cause.source();
    }
    if error.is_body() || error.is_decode() {
        return "Could not read the response body: the connection may have ended early".into();
    }
    if error.is_connect() {
        return "Could not connect: check the server address, port, and proxy settings".into();
    }
    "Could not complete the request: check the server and network connection".into()
}

pub struct ReqwestTransport(pub reqwest::Client);
impl HttpTransport for ReqwestTransport {
    async fn execute(&self, request: HttpRequest) -> Result<HttpResponse, String> {
        let started = Instant::now();
        let method =
            reqwest::Method::from_bytes(request.method.as_bytes()).map_err(|e| e.to_string())?;
        let ca_client = request
            .ca_certificate_pem
            .as_deref()
            .map(custom_ca_client)
            .transpose()?;
        let mut builder = ca_client
            .as_ref()
            .unwrap_or(&self.0)
            .request(method, &request.url);
        for (key, value) in request.headers {
            let name = reqwest::header::HeaderName::from_bytes(key.as_bytes())
                .map_err(|e| e.to_string())?;
            let value =
                reqwest::header::HeaderValue::from_str(&value).map_err(|e| e.to_string())?;
            builder = builder.header(name, value);
        }
        if !matches!(request.method.as_str(), "GET" | "HEAD") {
            builder = builder.body(request.body);
        }
        // The timeout encloses both receiving headers and streaming the entire response.
        let receive = async {
            let mut response = builder.send().await.map_err(safe_transport_message)?;
            let status = response.status();
            let headers = response
                .headers()
                .iter()
                .map(|(k, v)| (k.to_string(), v.to_str().unwrap_or("<binary>").to_owned()))
                .collect();
            let mut bytes = Vec::new();
            while let Some(chunk) = response.chunk().await.map_err(safe_transport_message)? {
                if bytes.len() + chunk.len() > 20 * 1024 * 1024 {
                    return Err("Response exceeds the 20 MiB preview limit".to_string());
                }
                bytes.extend_from_slice(&chunk);
            }
            Ok(HttpResponse {
                status: status.as_u16(),
                status_text: status.canonical_reason().unwrap_or("").into(),
                headers,
                size: bytes.len(),
                body: String::from_utf8_lossy(&bytes).into_owned(),
                duration_ms: started.elapsed().as_millis() as u64,
            })
        };
        if request.timeout_ms == 0 {
            receive.await
        } else {
            tokio::time::timeout(Duration::from_millis(request.timeout_ms), receive)
                .await
                .map_err(|_| "Request timed out".to_owned())?
        }
    }
}

pub struct GitHubUpdater(pub reqwest::Client);

fn bytes_to_hex(bytes: &[u8]) -> String {
    let mut out = String::with_capacity(bytes.len() * 2);
    for byte in bytes {
        use std::fmt::Write as _;
        let _ = write!(&mut out, "{byte:02x}");
    }
    out
}

#[cfg(any(target_os = "windows", test))]
fn encode_base64(input: &[u8]) -> String {
    const TABLE: &[u8; 64] = b"ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
    let mut out = String::with_capacity(input.len().div_ceil(3) * 4);
    for chunk in input.chunks(3) {
        let b0 = chunk[0];
        let b1 = *chunk.get(1).unwrap_or(&0);
        let b2 = *chunk.get(2).unwrap_or(&0);
        out.push(TABLE[(b0 >> 2) as usize] as char);
        out.push(TABLE[(((b0 & 0x03) << 4) | (b1 >> 4)) as usize] as char);
        if chunk.len() > 1 {
            out.push(TABLE[(((b1 & 0x0f) << 2) | (b2 >> 6)) as usize] as char);
        } else {
            out.push('=');
        }
        if chunk.len() > 2 {
            out.push(TABLE[(b2 & 0x3f) as usize] as char);
        } else {
            out.push('=');
        }
    }
    out
}

#[cfg(target_os = "windows")]
fn encode_powershell_utf16le(script: &str) -> String {
    let bytes: Vec<u8> = script
        .encode_utf16()
        .flat_map(|unit| unit.to_le_bytes())
        .collect();
    encode_base64(&bytes)
}

#[cfg(any(target_os = "windows", test))]
fn ps_quote(value: &str) -> String {
    format!("'{}'", value.replace('\'', "''"))
}

#[cfg(any(target_os = "windows", test))]
fn build_windows_updater_script(
    pid: u32,
    installer_path: &Path,
    staging_dir: &Path,
    fallback_exe: &Path,
) -> String {
    let installer = ps_quote(&installer_path.to_string_lossy());
    let dir = ps_quote(&staging_dir.to_string_lossy());
    let fallback = ps_quote(&fallback_exe.to_string_lossy());
    format!(
        r#"$ErrorActionPreference = 'SilentlyContinue'
try {{ Wait-Process -Id {pid} -Timeout 15 }} catch {{}}
Start-Sleep -Milliseconds 300
$p = Start-Process -FilePath {installer} -ArgumentList '/S','/UPDATE' -Wait -PassThru -WindowStyle Hidden
$target = $null
try {{
  $loc = (Get-ItemProperty -Path 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\Rivest' -Name 'InstallLocation').InstallLocation
  if ($loc) {{
    $candidate = Join-Path ($loc.Trim('"')) 'rivet.exe'
    if (Test-Path -LiteralPath $candidate -PathType Leaf) {{ $target = $candidate }}
  }}
}} catch {{}}
if (-not $target -and (Test-Path -LiteralPath {fallback} -PathType Leaf)) {{ $target = {fallback} }}
if ($target) {{ Start-Process -FilePath $target }}
Remove-Item -LiteralPath {dir} -Recurse -Force -ErrorAction SilentlyContinue
"#
    )
}

#[cfg(target_os = "windows")]
const UPDATER_CREATION_FLAGS: u32 = {
    const CREATE_NO_WINDOW: u32 = 0x0800_0000;
    const CREATE_NEW_PROCESS_GROUP: u32 = 0x0000_0200;
    // Never combine CREATE_NO_WINDOW with DETACHED_PROCESS: they are mutually exclusive
    // on Windows and cause powershell.exe -EncodedCommand to exit without running.
    CREATE_NO_WINDOW | CREATE_NEW_PROCESS_GROUP
};

#[cfg(target_os = "windows")]
fn spawn_windows_updater(installer_path: &Path, staging_dir: &Path) -> Result<(), String> {
    use std::os::windows::process::CommandExt;
    use std::path::PathBuf;
    use std::process::Stdio;

    let fallback_exe = std::env::current_exe().unwrap_or_else(|_| PathBuf::from("rivet.exe"));
    let script = build_windows_updater_script(
        std::process::id(),
        installer_path,
        staging_dir,
        &fallback_exe,
    );
    let encoded = encode_powershell_utf16le(&script);
    let system_root =
        std::env::var_os("SystemRoot").ok_or("Windows system directory unavailable")?;
    let powershell = PathBuf::from(system_root)
        .join("System32")
        .join("WindowsPowerShell")
        .join("v1.0")
        .join("powershell.exe");

    std::process::Command::new(powershell)
        .args([
            "-NoLogo",
            "-NoProfile",
            "-NonInteractive",
            "-WindowStyle",
            "Hidden",
            "-EncodedCommand",
            &encoded,
        ])
        .stdin(Stdio::null())
        .stdout(Stdio::null())
        .stderr(Stdio::null())
        .creation_flags(UPDATER_CREATION_FLAGS)
        .spawn()
        .map_err(|_| "Could not start the update installer process".to_string())?;
    Ok(())
}

#[cfg(not(target_os = "windows"))]
fn spawn_windows_updater(_installer_path: &Path, _staging_dir: &Path) -> Result<(), String> {
    Err("In-app updates are only supported on Windows desktop builds".into())
}

impl AppUpdater for GitHubUpdater {
    fn capabilities(&self) -> UpdaterCapabilities {
        #[cfg(target_os = "windows")]
        {
            if let Ok(exe) = std::env::current_exe() {
                if is_msix_executable_path(&exe) {
                    return UpdaterCapabilities {
                        can_self_update: false,
                        distribution: Distribution::Msix,
                    };
                }
            }
            UpdaterCapabilities {
                can_self_update: true,
                distribution: Distribution::Desktop,
            }
        }
        #[cfg(not(target_os = "windows"))]
        {
            UpdaterCapabilities {
                can_self_update: false,
                distribution: Distribution::Unsupported,
            }
        }
    }

    async fn fetch_latest_release_json(&self, current_version: &str) -> Result<String, String> {
        let response = tokio::time::timeout(
            Duration::from_secs(15),
            self.0
                .get(LATEST_RELEASE_API_URL)
                .header("Accept", "application/vnd.github+json")
                .header("Cache-Control", "no-cache")
                .header("User-Agent", format!("Rivest/{current_version}"))
                .send(),
        )
        .await
        .map_err(|_| "Timed out while checking GitHub Releases".to_string())?
        .map_err(safe_transport_message)?;

        if !response.status().is_success() {
            return Err("Could not fetch latest release metadata from GitHub".into());
        }
        response
            .text()
            .await
            .map_err(|_| "Could not read GitHub release metadata".to_string())
    }

    async fn fetch_checksums(&self, url: &str, current_version: &str) -> Result<String, String> {
        if !is_trusted_github_download_url(url) {
            return Err("Checksum URL is outside trusted GitHub hosts".into());
        }
        let mut response = tokio::time::timeout(
            Duration::from_secs(20),
            self.0
                .get(url)
                .header("User-Agent", format!("Rivest/{current_version}"))
                .send(),
        )
        .await
        .map_err(|_| "Timed out while downloading SHA256SUMS.txt".to_string())?
        .map_err(safe_transport_message)?;

        if !response.status().is_success() {
            return Err("Could not download release checksums".into());
        }
        let mut bytes = Vec::new();
        while let Some(chunk) = response.chunk().await.map_err(safe_transport_message)? {
            if bytes.len() + chunk.len() > 64 * 1024 {
                return Err("SHA256SUMS.txt exceeds maximum expected size".into());
            }
            bytes.extend_from_slice(&chunk);
        }
        String::from_utf8(bytes).map_err(|_| "SHA256SUMS.txt is not valid UTF-8".to_string())
    }

    async fn download_verify_and_launch(
        &self,
        manifest: &UpdateManifest,
        expected_sha256: &str,
        current_version: &str,
        on_progress: &(dyn Fn(UpdateProgress) + Send + Sync),
    ) -> Result<(), String> {
        if !is_trusted_github_download_url(&manifest.installer_url) {
            return Err("Installer URL is outside trusted GitHub hosts".into());
        }

        let nonce = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .map_err(|_| "System clock error".to_string())?
            .as_nanos();
        let staging_dir =
            std::env::temp_dir().join(format!("rivest-update-{}-{nonce}", std::process::id()));
        fs::create_dir(&staging_dir)
            .map_err(|_| "Could not create temporary update directory".to_string())?;
        let installer_path = staging_dir.join(&manifest.asset_name);

        let download_result = async {
            let mut response = tokio::time::timeout(
                Duration::from_secs(30),
                self.0
                    .get(&manifest.installer_url)
                    .header("User-Agent", format!("Rivest/{current_version}"))
                    .send(),
            )
            .await
            .map_err(|_| "Timed out connecting to update download".to_string())?
            .map_err(safe_transport_message)?;

            if !response.status().is_success() {
                return Err("Could not download the update installer".into());
            }

            let total_bytes = response.content_length().or(manifest.size);
            if let Some(total) = total_bytes {
                if total > MAX_UPDATE_BYTES {
                    return Err("Update installer exceeds the maximum allowed size".into());
                }
            }

            let mut file = fs::OpenOptions::new()
                .write(true)
                .create_new(true)
                .open(&installer_path)
                .map_err(|_| "Could not create update installer file".to_string())?;
            let mut hasher = Sha256::new();
            let mut downloaded: u64 = 0;
            let mut last_emitted: u64 = 0;

            while let Some(chunk) = tokio::time::timeout(Duration::from_secs(60), response.chunk())
                .await
                .map_err(|_| "Update download stalled".to_string())?
                .map_err(safe_transport_message)?
            {
                downloaded = downloaded.saturating_add(chunk.len() as u64);
                if downloaded > MAX_UPDATE_BYTES {
                    return Err("Update installer exceeds the maximum allowed size".into());
                }
                file.write_all(&chunk)
                    .map_err(|_| "Could not write downloaded update data".to_string())?;
                hasher.update(&chunk);
                if downloaded - last_emitted >= 64 * 1024 || total_bytes == Some(downloaded) {
                    last_emitted = downloaded;
                    on_progress(UpdateProgress {
                        phase: "downloading".into(),
                        version: manifest.version.clone(),
                        downloaded_bytes: downloaded,
                        total_bytes,
                    });
                }
            }
            file.flush()
                .map_err(|_| "Could not finalize downloaded update file".to_string())?;
            drop(file);

            on_progress(UpdateProgress {
                phase: "verifying".into(),
                version: manifest.version.clone(),
                downloaded_bytes: downloaded,
                total_bytes: total_bytes.or(Some(downloaded)),
            });

            let computed = bytes_to_hex(&hasher.finalize());
            if computed != expected_sha256.to_ascii_lowercase() {
                return Err(
                    "Update integrity check failed (SHA-256 mismatch). Download was discarded."
                        .into(),
                );
            }

            on_progress(UpdateProgress {
                phase: "installing".into(),
                version: manifest.version.clone(),
                downloaded_bytes: downloaded,
                total_bytes: total_bytes.or(Some(downloaded)),
            });

            spawn_windows_updater(&installer_path, &staging_dir)
        }
        .await;

        if download_result.is_err() {
            let _ = fs::remove_dir_all(&staging_dir);
        }
        download_result
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use tokio::{
        io::{AsyncReadExt, AsyncWriteExt},
        net::TcpListener,
    };
    #[test]
    fn missing_certificate_is_rejected_before_connecting() {
        assert_eq!(
            custom_ca_client("not a certificate").unwrap_err(),
            "Custom CA PEM does not contain a complete certificate"
        );
    }

    #[test]
    fn encodes_base64_and_quotes_powershell_paths() {
        assert_eq!(encode_base64(b"Rivest"), "Uml2ZXN0");
        assert_eq!(encode_base64(b"hi"), "aGk=");
        let script = build_windows_updater_script(
            42,
            Path::new(r"C:\Temp\O'Brien\Rivest_1.2.0_x64-setup.exe"),
            Path::new(r"C:\Temp\O'Brien"),
            Path::new(r"C:\Program Files\Rivest\rivet.exe"),
        );
        assert!(script.contains("'C:\\Temp\\O''Brien\\Rivest_1.2.0_x64-setup.exe'"));
        assert!(script.contains("'/S','/UPDATE'"));
        assert!(script.contains("Wait-Process -Id 42"));
    }

    #[cfg(target_os = "windows")]
    #[test]
    fn updater_creation_flags_actually_execute_powershell_encoded_command() {
        use std::os::windows::process::CommandExt;
        use std::process::Stdio;
        let nonce = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .unwrap()
            .as_nanos();
        let marker = std::env::temp_dir().join(format!(
            "rivest-updater-test-{}-{nonce}.txt",
            std::process::id()
        ));
        let script = format!(
            "Set-Content -LiteralPath {} -Value 'ok'",
            ps_quote(&marker.to_string_lossy())
        );
        let encoded = encode_powershell_utf16le(&script);
        let powershell = std::path::PathBuf::from(std::env::var_os("SystemRoot").unwrap())
            .join("System32")
            .join("WindowsPowerShell")
            .join("v1.0")
            .join("powershell.exe");
        let status = std::process::Command::new(powershell)
            .args([
                "-NoLogo",
                "-NoProfile",
                "-NonInteractive",
                "-WindowStyle",
                "Hidden",
                "-EncodedCommand",
                &encoded,
            ])
            .stdin(Stdio::null())
            .stdout(Stdio::null())
            .stderr(Stdio::null())
            .creation_flags(UPDATER_CREATION_FLAGS)
            .status()
            .unwrap();
        assert!(status.success());
        let content = fs::read_to_string(&marker).unwrap_or_default();
        let _ = fs::remove_file(&marker);
        assert_eq!(content.trim(), "ok");
    }
    #[tokio::test]
    #[ignore = "Requires loopback networking; run explicitly outside the restricted sandbox"]
    async fn executes_real_http_against_a_local_fixture() {
        let listener = TcpListener::bind("127.0.0.1:0").await.unwrap();
        let address = listener.local_addr().unwrap();
        let server = tokio::spawn(async move {
            let (mut socket, _) = listener.accept().await.unwrap();
            let mut buffer = [0u8; 4096];
            let size = socket.read(&mut buffer).await.unwrap();
            let request = String::from_utf8_lossy(&buffer[..size]).to_lowercase();
            assert!(request.contains("get /health?verbose=1"));
            assert!(request.contains("x-rivet: integration"));
            socket.write_all(b"HTTP/1.1 200 OK\r\nContent-Type: application/json\r\nContent-Length: 11\r\nConnection: close\r\n\r\n{\"ok\":true}").await.unwrap();
        });
        let transport = ReqwestTransport(reqwest::Client::builder().no_proxy().build().unwrap());
        let response = crate::application::send_request(
            &transport,
            HttpRequest {
                method: "GET".into(),
                url: format!("http://{address}/health?verbose=1"),
                headers: vec![("X-Rivet".into(), "integration".into())],
                body: String::new(),
                timeout_ms: 5000,
                ca_certificate_pem: None,
            },
        )
        .await
        .unwrap();
        assert_eq!(response.status, 200);
        assert_eq!(response.body, "{\"ok\":true}");
        assert_eq!(response.size, 11);
        server.await.unwrap();
    }
}
