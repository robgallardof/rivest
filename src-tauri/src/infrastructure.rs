use crate::domain::{HttpRequest, HttpResponse, HttpTransport};
use std::{
    error::Error,
    io::{Error as IoError, ErrorKind},
    time::{Duration, Instant},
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
