# Delivery plan

## 1. Reproducible delivery and trust

Generate and commit pnpm-lock.yaml against the registry before shipping; require pnpm install --frozen-lockfile for release builds. Pin workflow actions to reviewed commit SHAs. Run the Windows, macOS and Linux matrix. Test macOS Apple Silicon and Intel explicitly; declare supported Linux distributions only after clean-machine installation. Smoke test install, launch, request via local fixture, restart, upgrade and uninstall. Publish checksums and release notes. Sign and timestamp the Windows executable and installer with Authenticode; sign macOS with Developer ID, notarize and staple. Verify signatures after packaging. Keep keys in protected release infrastructure. Never request antivirus exclusions; submit reproducible false positives to the vendor. Signing does not guarantee reputation or prevent false positives.

## 2. Local data and preferences

Introduce a Rust repository backed by SQLite with versioned migrations, transactional backups, and a one-time import from WebView storage. Separate profiles, preferences, workspaces, environments, history and response baselines. Persist layout, panel size, language, theme, proxy rules and per-workspace defaults; support reset and a redacted settings export. Keep secrets in the OS credential store, with explicit failure if unavailable. History and snapshots require retention limits and clear/delete controls. Test interrupted migration, restart, upgrade, backup restore, recovery and secret exclusion from logs and exports.

## 3. Competitive gaps

- Bruno: Git-friendly collection files, CLI, environment overrides, JSON/CSV runner and CI reports. Start with deterministic, versioned files and an exit code driven by assertions.
- Insomnia: GraphQL introspection, WebSocket, SSE and gRPC; OAuth 2.0 PKCE, cookies, multipart, and mTLS. Ship each protocol with a local fixture and platform smoke test.
- Postman and Thunder Client: collection-level defaults, data-driven runs, import/export fidelity, and OpenAPI workflows. Test real fixtures and report unsupported fields before committing an import. Add Insomnia v5 and Bruno adapters.
- Rivet: prioritize a side-by-side environment diff with volatile-field filters, a variable origin inspector, and reproducible cases with redacted inputs. Keep core local workflows free and account-free.

## Release gate

Unit tests cover variable scopes, conversion, redaction and diffs. Rust integration covers transport, timeout, cancellation and migrations. Browser E2E covers workflows and narrow viewports in ES and EN. Verify the actual installed application on each advertised OS; a build artifact alone does not establish support.

References: [Tauri distribution](https://v2.tauri.app/distribute/), [Windows signing](https://tauri.app/distribute/sign/windows/), [Bruno CLI](https://blog.usebruno.com/bruno-cli), [Insomnia requests](https://developer.konghq.com/insomnia/requests/), [Thunder Client import/export](https://docs.thunderclient.com/features/import).
