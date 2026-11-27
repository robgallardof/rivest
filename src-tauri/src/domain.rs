use serde::{Deserialize, Serialize};

pub const MAX_CA_PEM_BYTES: usize = 128 * 1024;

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
}
