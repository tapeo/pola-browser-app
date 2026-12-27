## Change

Pola is also available as an AppImage for Linux x64, requested in https://github.com/tapeo/pola-browser-app/issues/1. This replaces the decision of `2026-12-21_21-00_supporto-linux` not to ship one.

## Decisions

- **The launcher never adds `--no-sandbox` and never blocks the start: Chromium decides.** `resources/AppRun` is our launcher. Where AppArmor restricts user namespaces it explains why, asks for the administrator password once and adds `/etc/apparmor.d/pola-appimage` for the path of the file. If that is refused or fails, or user namespaces are turned off, it shows a warning and starts Pola anyway, as Helium does: a wrong check must not keep out someone who can run it. A profile already installed for that path is not asked for again, even when it is not active.
- The approach is the one Helium uses; their script is GPL-3.0, so ours is written from scratch. Do not copy from it.
- Do not go back to electron-builder's launcher: it adds `--no-sandbox` silently, and its `unshare` probe can pass on systems where `unshare` has its own AppArmor profile while Pola does not.
- `patches/app-builder-lib@26.18.0.patch` puts `resources/AppRun` in the package. Redo it when electron-builder is updated.
- The published file is always `Pola-x64.AppImage`: the profile is tied to the path, so a versioned name would ask for the password at every update.
- The app is recognised as an AppImage by `AppRun` next to the executable plus `APPIMAGE`; the variable alone can leak from another AppImage that opened Pola.
- No AppImageUpdate support: updates stay a notice with a download, as for the other packages.

## Files

- `resources/AppRun`, `patches/app-builder-lib@26.18.0.patch`, `scripts/app-run.test.ts` (created)
- `src/shared/main/app-image.ts`, `src/features/default-browser/main/desktop-entry.linux.ts` with tests (created)
- `electron-builder.yml`, `pnpm-workspace.yaml`, `pnpm-lock.yaml`, `.github/workflows/release.yml` (modified)
- `scripts/release-build.mjs`, `release-manifest.mjs`, `release-manifest.d.mts`, `release-publish.mjs` and release tests (modified)
- `src/features/default-browser/main/{index,platform,platform.linux,platform.test}.ts`, `src/features/sync/main/engine.ts` (modified)
- `src/features/updater/renderer/UpdatesCard.tsx`, `src/shared/common/i18n/catalog-services.ts` (modified)
- `docs/{features,building,architecture}.md` (modified)
- `../pola-web/app/lib/latest.ts`, `../pola-web/app/download/page.tsx` (modified)

## Verification

- Typecheck, lint and 1326 unit tests passed; the AppImage was built and its menu entry checked.
- GitHub Actions, Ubuntu 24.04, real AppImage with `pkexec` authorised by a test rule: explanation, profile installed, Pola reopened by itself with the sandbox and without `--no-sandbox`; no request at the second launch; after Cancel, the warning appears and Chromium closes instead of running without the sandbox.
- Not tested: Ubuntu's own password window, and Fedora.
