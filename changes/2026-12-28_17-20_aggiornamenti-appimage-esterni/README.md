## Change

AppImage releases now carry update information and publish a `.zsync` file, requested in https://github.com/tapeo/pola-browser-app/issues/2, so AppManager and AppImageUpdate can update the AppImage in place. This replaces the decision of `2026-12-27_14-00_appimage-linux` not to support AppImageUpdate.

## Decisions

- **Update information.** The AppImage `.upd_info` section holds `gh-releases-zsync|tapeo|pola-browser-app|latest|Pola-x64.AppImage.zsync`. Published names stay unversioned (`Pola-x64.AppImage` and `Pola-x64.AppImage.zsync`) because the AppArmor profile is tied to the AppImage path.
- **Desktop entry.** `patches/app-builder-lib@26.18.0.patch` makes `X-AppImage-Version` use `appInfo.version` instead of `buildVersion`; do not revert it when electron-builder is updated, and keep `buildVersion` itself.
- **Release builds only.** `scripts/release-build.mjs` `buildLinux` writes `.upd_info` and runs `zsyncmake` after electron-builder; ordinary local packages have neither and cannot be mistaken for official builds. The build fails if `.upd_info` is missing or too small. `zsyncmake` comes from `zsync` in the Linux CI job and `brew install zsync` on the Mac for `pnpm release --local`.
- **Legacy SHA-1.** zsyncmake 0.8 (Homebrew) writes `File-Hash: SHA-256` without `SHA-1`; `ensureZsyncSha1` adds the legacy `SHA-1` header so every `.zsync` is verified the same way and older clients get the whole-file check.
- **Publish.** The `.zsync` is uploaded as `Pola-x64.AppImage.zsync` before `latest.json`; `readBuild` also hashes the `.zsync` beside the AppImage.
- **Limits.** AppManager and AppImageUpdate do not verify the `latest.json` signature, and `rolloutPercent` is irrelevant while it stays 100. Installed 1.9.0 has no update information and needs one manual download; release 1.9.0 stays unchanged. A broken release is followed by a newer version, never withdrawn, because AppManager compares content rather than version order.
- **Issue stays open.** The first real automatic update happens with the release after the next one; keep the issue open until then.

## Files

- `scripts/appimage-update.mjs`, `scripts/appimage-update.d.mts`, `scripts/appimage-update.test.ts` (created)
- `scripts/release-build.mjs`, `scripts/release-build.d.mts`, `scripts/release-build.test.ts`, `scripts/release-publish.mjs`, `scripts/release-ci.test.ts`, `scripts/release-record.test.ts` (modified)
- `patches/app-builder-lib@26.18.0.patch`, `pnpm-lock.yaml`, `.github/workflows/release.yml` (modified)
- `docs/{features,building,architecture}.md` (modified)

## Verification

- Typecheck, lint and unit tests passed on the Mac.
- On the published 1.9.0 AppImage, whose `.upd_info` is empty: `writeAppImageUpdateInfo` wrote the update string; `zsyncmake` 0.8 plus `ensureZsyncSha1` created the `.zsync`.
- A test AppImage built with electron-builder has `X-AppImage-Version=1.9.0` in its desktop entry.
- Not tested yet: the full release build on GitHub (zsync 0.6.2) and the first real automatic update with AppManager and AppImageUpdate on Ubuntu 24.04.
