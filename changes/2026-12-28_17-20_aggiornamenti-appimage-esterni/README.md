## Change

AppImage releases now carry update information and publish a `.zsync` file, requested in https://github.com/tapeo/pola-browser-app/issues/2, so AppManager and AppImageUpdate can update the AppImage in place. This replaces the decision of `2026-12-27_14-00_appimage-linux` not to support AppImageUpdate.

## Decisions

- **Update information.** The AppImage `.upd_info` section holds `gh-releases-zsync|tapeo|pola-browser-app|latest|Pola-x64.AppImage.zsync`. Published names stay unversioned (`Pola-x64.AppImage` and `Pola-x64.AppImage.zsync`) because the AppArmor profile is tied to the AppImage path.
- **Desktop entry.** `patches/app-builder-lib@26.18.0.patch` makes `X-AppImage-Version` use `appInfo.version` instead of `buildVersion`; do not revert it when electron-builder is updated, and keep `buildVersion` itself. `X-AppImage-Homepage` lives under `appImage.desktop.entry`, not `linux`, so the .deb and .rpm do not get it.
- **Release builds only.** `scripts/release-build.mjs` `buildLinux` writes `.upd_info` and runs `zsyncmake` after electron-builder; ordinary local packages have neither and cannot be mistaken for official builds. The build fails if `.upd_info` is missing or too small. `zsyncmake` comes from `zsync` in the Linux CI job and `brew install zsync` on the Mac for `pnpm release --local`.
- **Legacy SHA-1.** zsyncmake 0.8 (Homebrew) writes `File-Hash: SHA-256` without `SHA-1`; `ensureZsyncSha1` adds the legacy `SHA-1` header so every `.zsync` is verified the same way and older clients get the whole-file check.
- **Publish check.** `release-publish.mjs` re-reads `.upd_info` and checks the `.zsync` Filename/URL, Length and SHA-1 against the versioned AppImage before creating the draft; the `.zsync` is uploaded as `Pola-x64.AppImage.zsync` before `latest.json`.
- **Limits.** AppManager and AppImageUpdate do not verify the `latest.json` signature, and `rolloutPercent` is irrelevant while it stays 100. Installed 1.9.0 has no update information and needs one manual download; release 1.9.0 stays unchanged. A broken release is followed by a newer version, never withdrawn, because AppManager compares content rather than version order. Enable GitHub immutable releases in the repository settings.
- **Real check still needed.** Before closing the issue, update two versions with AppManager and AppImageUpdate on Ubuntu 24.04, with Pola open, and confirm the path and AppArmor profile stay unchanged.

## Files

- `scripts/appimage-update.mjs`, `scripts/appimage-update.d.mts`, `scripts/appimage-update.test.ts` (created)
- `scripts/release-build.mjs`, `scripts/release-build.d.mts`, `scripts/release-build.test.ts`, `scripts/release-publish.mjs`, `scripts/release-ci.test.ts`, `scripts/release-record.test.ts` (modified)
- `patches/app-builder-lib@26.18.0.patch`, `pnpm-lock.yaml`, `electron-builder.yml`, `.github/workflows/release.yml` (modified)
- `docs/{features,building,architecture}.md` (modified)

## Verification

- Typecheck, lint and 1334 unit tests passed on the Mac.
- On the published 1.9.0 AppImage, whose `.upd_info` is empty: `writeAppImageUpdateInfo` wrote the update string, `zsyncmake` 0.8 plus `ensureZsyncSha1` created the `.zsync`, and `assertAppImageUpdateFiles` passed.
- A test AppImage built with electron-builder has `X-AppImage-Version=1.9.0` and `X-AppImage-Homepage=https://polabrowser.com` in its desktop entry.
- Not tested yet: the full release build on GitHub (zsync 0.6.2) and the two-version update with AppManager and AppImageUpdate on Ubuntu 24.04. Immutable releases still to enable in the GitHub repository settings.
