## Change

Release 1.3.0 metadata and documentation: version 1.3.0, build 1017, release notes for the windows, passwords, link preview, site permissions and unread badges, and limits aligned with the code.

## Decisions

- Linux limits keep only the keyring and license constraints: iCloud, Safari and Arc are removed like on Windows, where they are not available by design.
- Passwords and secondary windows are listed as not synced; Touch ID applies only on macOS.
- Web Push is removed from the 1.3.0 notes, the site and `docs/features.md`. The code stays in the build: a packaged build has no push server (`POLA_PUSH_SERVER_URL` is not set), so it answers `NotSupportedError`. It is announced again in 1.3.1 once a push server is confirmed (Mozilla written permission or our own autopush-rs instance). Before 1.3.1, fix the stale-subscription case in `handleHello` (`autopush.ts`) when the server URL changes.
- Extension limits add `chrome.action.setIcon` with `imageData` and the `chrome.downloads` stubs, both verified in `electron-chrome-extensions` 4.10.0.

## Files

- `package.json` (1.3.0), `electron-builder.yml` (buildVersion 1017)
- `release-notes/1.3.0.md`, `docs/features.md`, `docs/compatibility.md`

## Verification

Documentation and version only: no code changed in this step, so no test run here. The site repo (`pola-web`, branch `release-1.3.0`) passes lint, typecheck and build on the client.
