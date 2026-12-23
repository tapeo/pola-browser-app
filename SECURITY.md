# Security

Pola is a browser and handles untrusted web content.

## Reporting a vulnerability

Open a private report from the **Security** tab of the GitHub repository (Report a vulnerability). Do not post exploitable details in a public issue.

Include the Pola version, the operating system and the steps to reproduce the problem.

## Security model

- Every view uses `contextIsolation`, `sandbox` and no Node integration.
- The sidebar renderer talks to the main process only through typed commands validated with zod. `pola:command` accepts only Pola renderers (main window, registered overlays, auxiliary windows) and tab contents, including the DRM warning page.
- The tab preload exposes no page bridge: media uses an injected script through `postMessage`; password helpers use `ipcRenderer` channels with validated payloads and same-site frame checks.
- Passwords live in `passwords.vault` in the user data folder, encrypted with AES-256-GCM under a random key protected by Electron asynchronous `safeStorage`; they are never synced, never in `ViewState`, and `passwords.reveal`, `passwords.copy` and `passwords.exportCsv` ask for Touch ID on macOS when available. CSV export and import are explicit user actions and the plaintext import file can be moved to the Trash. The password menu is a transparent `WebContentsView` outside the page with a 500 ms click guard against clickjacking.
- Profiles are separate persistent partitions (`persist:profile-<id>`).
