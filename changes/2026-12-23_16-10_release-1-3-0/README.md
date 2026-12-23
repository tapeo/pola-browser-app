## Change

Release 1.3.0 metadata and documentation: version 1.3.0, build 1017, release notes for the windows, passwords, link preview, site permissions and unread badges, and limits aligned with the code.

## Decisions

- Linux limits keep only the keyring and license constraints: iCloud, Safari and Arc are removed like on Windows, where they are not available by design.
- Passwords and secondary windows are listed as not synced; Touch ID applies only on macOS.
- Web Push is announced in the 1.3.0 release notes at the user's request. Release blocker: a packaged build has no push server unless `POLA_PUSH_SERVER_URL` is set at build time, and `changes/2026-12-23_16-05_web-push` requires a written confirmation from Mozilla or a server of our own before a release. Without it, the announced feature answers `NotSupportedError`.
- Extension limits add `chrome.action.setIcon` with `imageData` and the `chrome.downloads` stubs, both verified in `electron-chrome-extensions` 4.10.0.

## Files

- `package.json` (1.3.0), `electron-builder.yml` (buildVersion 1017)
- `release-notes/1.3.0.md`, `docs/features.md`, `docs/compatibility.md`

## Verification

Documentation and version only: no code changed in this step, so no test run here. The site repo (`pola-web`, branch `release-1.3.0`) passes lint, typecheck and build on the client.
