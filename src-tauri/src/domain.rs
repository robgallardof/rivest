use serde::{Deserialize, Serialize};

pub const MAX_CA_PEM_BYTES: usize = 128 * 1024;
pub const MAX_UPDATE_BYTES: u64 = 256 * 1024 * 1024;
pub const LATEST_RELEASE_API_URL: &str =
    "https://api.github.com/repos/robgallardof/rivest/releases/latest";

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub enum Distribution {
    Desktop,
    Msix,
    #[cfg_attr(target_os = "windows", allow(dead_code))]
    Unsupported,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct UpdaterCapabilities {
    pub can_self_update: bool,
    pub distribution: Distribution,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct UpdateManifest {
    pub version: String,
    pub asset_name: String,
    pub installer_url: String,
    pub checksums_url: String,
    pub size: Option<u64>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct UpdateProgress {
    pub phase: String,
    pub version: String,
    pub downloaded_bytes: u64,
    pub total_bytes: Option<u64>,
}

pub fn parse_semver_parts(value: &str) -> Option<(u64, u64, u64)> {
    let stripped = value.strip_prefix('v').unwrap_or(value);
    let mut parts = stripped.split('.');
    let major = parts.next()?.parse::<u64>().ok()?;
    let minor = parts.next()?.parse::<u64>().ok()?;
    let patch = parts.next()?.parse::<u64>().ok()?;
    if parts.next().is_some() {
        return None;
    }
    Some((major, minor, patch))
}

pub fn newer_stable_version(candidate: &str, current: &str) -> Option<String> {
    let next = parse_semver_parts(candidate)?;
    let installed = parse_semver_parts(current)?;
    if next > installed {
        Some(format!("{}.{}.{}", next.0, next.1, next.2))
    } else {
        None
    }
}

pub fn is_trusted_github_download_url(raw: &str) -> bool {
    let Ok(parsed) = url::Url::parse(raw) else {
        return false;
    };
    if parsed.scheme() != "https" {
        return false;
    }
    matches!(
        parsed.host_str(),
        Some("github.com")
            | Some("objects.githubusercontent.com")
            | Some("release-assets.githubusercontent.com")
            | Some("github-releases.githubusercontent.com")
    )
}

#[derive(Deserialize)]
struct GitHubReleasePayload {
    tag_name: Option<String>,
    draft: Option<bool>,
    prerelease: Option<bool>,
    assets: Option<Vec<GitHubReleaseAsset>>,
}

#[derive(Deserialize)]
struct GitHubReleaseAsset {
    name: String,
    browser_download_url: String,
    size: Option<u64>,
}

pub fn select_windows_update_manifest(
    release_json: &str,
    current_version: &str,
) -> Result<Option<UpdateManifest>, String> {
    let payload: GitHubReleasePayload =
        serde_json::from_str(release_json).map_err(|_| "Invalid release metadata")?;
    if payload.draft.unwrap_or(false) || payload.prerelease.unwrap_or(false) {
        return Ok(None);
    }
    let Some(tag) = payload.tag_name.as_deref() else {
        return Ok(None);
    };
    let Some(version) = newer_stable_version(tag, current_version) else {
        return Ok(None);
    };
    let assets = payload.assets.unwrap_or_default();
    let expected_name = format!("Rivest_{version}_x64-setup.exe");
    let installer = assets
        .iter()
        .find(|asset| asset.name == expected_name)
        .ok_or_else(|| format!("Windows installer asset {expected_name} is missing from the release"))?;
    let checksums = assets
        .iter()
        .find(|asset| asset.name == "SHA256SUMS.txt")
        .ok_or_else(|| "Release SHA256SUMS.txt is missing; refusing unverified update".to_string())?;
    if !is_trusted_github_download_url(&installer.browser_download_url)
        || !is_trusted_github_download_url(&checksums.browser_download_url)
    {
        return Err("Update download URL is outside trusted GitHub hosts".into());
    }
    if let Some(size) = installer.size {
        if size > MAX_UPDATE_BYTES {
            return Err("Update installer exceeds the maximum allowed size".into());
        }
    }
    Ok(Some(UpdateManifest {
        version,
        asset_name: installer.name.clone(),
        installer_url: installer.browser_download_url.clone(),
        checksums_url: checksums.browser_download_url.clone(),
        size: installer.size,
    }))
}

pub fn parse_sha256_for_asset(sums_text: &str, asset_name: &str) -> Option<String> {
    for raw_line in sums_text.lines() {
        let line = raw_line.trim();
        if line.is_empty() {
            continue;
        }
        let mut parts = line.split_whitespace();
        let hash = parts.next()?;
        let file = parts.next()?.trim_start_matches('*');
        if file == asset_name
            && hash.len() == 64
            && hash.bytes().all(|b| b.is_ascii_hexdigit())
        {
            return Some(hash.to_ascii_lowercase());
        }
    }
    None
}

pub fn is_msix_executable_path(path: &std::path::Path) -> bool {
    path.to_string_lossy()
        .to_ascii_lowercase()
        .contains("\\windowsapps\\")
}

pub trait AppUpdater: Send + Sync {
    fn capabilities(&self) -> UpdaterCapabilities;
    fn fetch_latest_release_json(
        &self,
        current_version: &str,
    ) -> impl std::future::Future<Output = Result<String, String>> + Send;
    fn fetch_checksums(
        &self,
        url: &str,
        current_version: &str,
    ) -> impl std::future::Future<Output = Result<String, String>> + Send;
    fn download_verify_and_launch(
        &self,
        manifest: &UpdateManifest,
        expected_sha256: &str,
        current_version: &str,
        on_progress: &(dyn Fn(UpdateProgress) + Send + Sync),
    ) -> impl std::future::Future<Output = Result<(), String>> + Send;
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct HttpRequest {
    pub method: String,
    pub url: String,
    pub headers: Vec<(String, String)>,
    pub body: String,
    pub timeout_ms: u64,
    pub ca_certificate_pem: Option<String>,
}

impl HttpRequest {
    pub fn validate(&self) -> Result<(), String> {
        let url = url::Url::parse(&self.url).map_err(|_| "Invalid URL")?;
        if !matches!(url.scheme(), "http" | "https") || url.host_str().is_none() {
            return Err("Only HTTP and HTTPS URLs are supported".into());
        }
        if !["GET", "POST", "PUT", "PATCH", "DELETE", "HEAD", "OPTIONS"]
            .contains(&self.method.as_str())
        {
            return Err("Unsupported HTTP method".into());
        }
        if self.timeout_ms > i32::MAX as u64 {
            return Err("Timeout exceeds the supported timer range".into());
        }
        if self.body.len() > 10 * 1024 * 1024 {
            return Err("Request body exceeds 10 MiB".into());
        }
        if let Some(pem) = &self.ca_certificate_pem {
            if url.scheme() != "https" {
                return Err("A custom CA can only be used with HTTPS".into());
            }
            if pem.len() > MAX_CA_PEM_BYTES {
                return Err("Custom CA PEM exceeds 128 KiB".into());
            }
            if pem.contains("PRIVATE KEY-----") {
                return Err("Use a public CA certificate, not a private key".into());
            }
        }
        Ok(())
    }
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct HttpResponse {
    pub status: u16,
    pub status_text: String,
    pub headers: Vec<(String, String)>,
    pub body: String,
    pub duration_ms: u64,
    pub size: usize,
}

pub trait HttpTransport: Send + Sync {
    fn execute(
        &self,
        request: HttpRequest,
    ) -> impl std::future::Future<Output = Result<HttpResponse, String>> + Send;
}

#[cfg(test)]
mod tests {
    use super::*;
    fn request() -> HttpRequest {
        HttpRequest {
            method: "GET".into(),
            url: "http://localhost:3000".into(),
            headers: vec![],
            body: String::new(),
            timeout_ms: 30000,
            ca_certificate_pem: None,
        }
    }
    #[test]
    fn accepts_local_api() {
        assert!(request().validate().is_ok());
    }
    #[test]
    fn rejects_file_urls() {
        let mut r = request();
        r.url = "file:///etc/passwd".into();
        assert!(r.validate().is_err());
    }
    #[test]
    fn rejects_invalid_timeout() {
        let mut r = request();
        r.timeout_ms = 0;
        assert!(r.validate().is_ok());
        r.timeout_ms = 600_000;
        assert!(r.validate().is_ok());
        r.timeout_ms = i32::MAX as u64 + 1;
        assert!(r.validate().is_err());
    }
    #[test]
    fn rejects_invalid_method() {
        let mut r = request();
        r.method = "INVALID".into();
        assert!(r.validate().is_err());
    }

    #[test]
    fn custom_ca_requires_https() {
        let mut r = request();
        r.ca_certificate_pem = Some("placeholder".into());
        assert_eq!(
            r.validate().unwrap_err(),
            "A custom CA can only be used with HTTPS"
        );
    }

    #[test]
    fn rejects_private_keys_in_a_ca_bundle() {
        let mut r = request();
        r.url = "https://localhost:3000".into();
        r.ca_certificate_pem = Some("-----BEGIN ENCRYPTED PRIVATE KEY-----".into());
        assert_eq!(
            r.validate().unwrap_err(),
            "Use a public CA certificate, not a private key"
        );
    }

    #[test]
    fn limits_ca_bundle_size() {
        let mut r = request();
        r.url = "https://localhost:3000".into();
        r.ca_certificate_pem = Some("a".repeat(MAX_CA_PEM_BYTES + 1));
        assert_eq!(r.validate().unwrap_err(), "Custom CA PEM exceeds 128 KiB");
    }

    #[test]
    fn parses_valid_release_manifest_and_rejects_untrusted_or_prerelease() {
        let json = r#"{
            "tag_name": "v1.2.0",
            "draft": false,
            "prerelease": false,
            "assets": [
                { "name": "Rivest_1.2.0_x64-setup.exe", "browser_download_url": "https://github.com/robgallardof/rivest/releases/download/v1.2.0/Rivest_1.2.0_x64-setup.exe", "size": 12345 },
                { "name": "SHA256SUMS.txt", "browser_download_url": "https://github.com/robgallardof/rivest/releases/download/v1.2.0/SHA256SUMS.txt", "size": 128 }
            ]
        }"#;
        let manifest = select_windows_update_manifest(json, "1.1.3")
            .unwrap()
            .expect("expected update");
        assert_eq!(manifest.version, "1.2.0");
        assert_eq!(manifest.asset_name, "Rivest_1.2.0_x64-setup.exe");

        assert!(select_windows_update_manifest(json, "1.2.0").unwrap().is_none());

        let untrusted = json.replace("https://github.com", "https://evil.example.com");
        assert!(select_windows_update_manifest(&untrusted, "1.1.3").is_err());

        let prerelease = json.replace("\"prerelease\": false", "\"prerelease\": true");
        assert!(select_windows_update_manifest(&prerelease, "1.1.3").unwrap().is_none());
    }

    #[test]
    fn extracts_expected_sha256_for_asset_only() {
        let hash = "00d836fb4f0201ab5ed7cf22ba1005d71ec2e21e834e7a46edb5a5b374e87ba4";
        let sums = format!(
            "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa  other.exe\n{hash}  Rivest_1.2.0_x64-setup.exe\n"
        );
        assert_eq!(
            parse_sha256_for_asset(&sums, "Rivest_1.2.0_x64-setup.exe").as_deref(),
            Some(hash)
        );
        assert_eq!(parse_sha256_for_asset(&sums, "missing.exe"), None);
        assert_eq!(parse_sha256_for_asset("not-a-hash  Rivest_1.2.0_x64-setup.exe", "Rivest_1.2.0_x64-setup.exe"), None);
    }

    #[test]
    fn detects_msix_windowsapps_path() {
        assert!(is_msix_executable_path(std::path::Path::new(
            r"C:\Program Files\WindowsApps\RobertoGalalrdo.RivetAPIClient_1.1.3.0_x64__abc\rivet.exe"
        )));
        assert!(!is_msix_executable_path(std::path::Path::new(
            r"C:\Users\kingg\AppData\Local\Rivest\rivet.exe"
        )));
    }
}
