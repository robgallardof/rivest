# HTTPS and transport diagnostics

Rivet should keep certificate and hostname verification enabled. For a local API whose HTTPS certificate was signed by a private CA, provide the **public CA certificate** as PEM on that request and use a URL whose host is covered by the server certificate's Subject Alternative Name (SAN). For example, a certificate with only a DNS SAN for localhost does not cover 127.0.0.1. Do not paste a private key into the CA field. If the server asks Rivet for a client certificate, that requires mutual TLS (mTLS), a separate feature.

The staged delivery adds optional per-request CA input over Tauri IPC and improves transport errors. This is native desktop functionality, not an override for browser fetch. Review the integration patch and run its tests before marking the feature as shipped. It does not add trust to the OS, bypass validation, or implement mTLS.

## Verification before release

- Start an HTTPS fixture bound to loopback with a disposable test CA and a server certificate containing DNS:localhost. Bind an ephemeral port, send a known JSON response, and tear down the fixture at test completion.
- Check that the default client rejects the fixture, the matching CA succeeds, a different CA still fails, and changing the URL to an IP absent from the SAN still fails when using the correct CA. Also cover malformed PEM, HTTP with a CA supplied, timeout, cancellation, and 4xx/5xx as ordinary HTTP responses.
- Test that the custom CA does not change trust on a separate request. Check cross-origin redirects explicitly; the custom-trust scope must not silently extend to unrelated origins.
- Ensure errors in both locales identify the likely cause without exposing credentials, URL query values, authorization headers or request bodies. Verify the browser preview explains that custom trust requires the native client.
- Run the fixture in the native test matrix, then smoke test the packaged Windows, macOS and Linux client with a clean profile. Keep fixture keys ephemeral or strictly scoped to test data. Report blocked checks separately from passed checks.

## Follow-up

Add typed IPC errors with stable codes for TLS, DNS/connectivity, timeout, cancellation, malformed request and body transfer. Keep response status and transport failures separate. Consider managed per-origin CA profiles with visible fingerprints and expiry, then mTLS with explicit per-origin client identities and encrypted or OS-backed key storage. Confirm behavior by platform and document the trust model before promoting either to a release feature.

## References

- [Reqwest ClientBuilder](https://docs.rs/reqwest/latest/reqwest/struct.ClientBuilder.html): custom trust roots, TLS verification switches, and client identity.
- [Rustls ConfigBuilder](https://docs.rs/rustls/latest/rustls/struct.ConfigBuilder.html): certificate names and SAN validation.
- [Tauri IPC error handling](https://v2.tauri.app/develop/calling-rust/#error-handling): serializable command errors and frontend promise rejection.
