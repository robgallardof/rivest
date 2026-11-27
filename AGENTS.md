# Working in Rivet

Keep Rust dependencies pointing inward: domain defines rules and ports; application orchestrates; infrastructure implements; Tauri commands only adapt the boundary.

Keep request preparation, file conversion and response comparisons pure and testable. Never execute imported scripts or shell commands as part of importing configurations. Report unsupported fields and modes visibly.

Preserve both ES and EN UI strings, both themes and navigation at narrow widths. Prefer usable tools over decorative controls. Never claim a feature is implemented if only its roadmap entry exists.

Run the relevant unit tests and build for changes. Use the browser suite for UI flows. Native loopback integration is explicitly opt-in because the restricted creation environment blocks loopback traffic. Do not hide a blocked check as a passing test.

Do not publish or push this project without user instructions. Do not commit node_modules, build outputs, user collections or credentials. See README.md and docs/PRODUCT.md for current scope and limits.
