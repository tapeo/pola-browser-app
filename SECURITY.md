# Security

Pola is a browser and handles untrusted web content.

## Reporting a vulnerability

Open a private report from the **Security** tab of the GitHub repository (Report a vulnerability). Do not post exploitable details in a public issue.

Include the Pola version, the operating system and the steps to reproduce the problem.

## Security model

- Every view uses `contextIsolation`, `sandbox` and no Node integration.
- The sidebar renderer talks to the main process only through typed commands validated with zod.
- The tab preload exposes only the media bridge; the injected script exchanges strings through `postMessage`.
- Profiles are separate persistent partitions (`persist:profile-<id>`).
