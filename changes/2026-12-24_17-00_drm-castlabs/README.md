## Change

Protected video plays again: Pola goes back to the castLabs Electron build and signs macOS and Windows with castLabs VMP (EVS).

## Decisions

- runtime is `v45.5.0+wvcus`, older than the 45.8.2 it replaces; release 1.7.0 waits for a castLabs build with at least the 45.8.2 fixes
- macOS signs in `afterPack` before `codesign`, Windows in `afterSign`; never the other way round
- `pnpm release` requires `EVS_ACCOUNT_NAME` and `EVS_PASSWD` for macOS and Windows and runs `verify-pkg`
- castLabs releases from December 2026 are unsigned, so `pnpm dev` has no DRM until `node_modules/electron/dist` is signed
- Widevine is downloaded at runtime, never bundled, and startup never waits for it
- release 1.7.0 also waits for the password detection and saving work
- the release workflow needs a GitHub environment `release` with the two EVS secrets before the next release
- a Playwright-launched Electron reports Widevine as `not-supported`, so e2e covers only the unavailable state; check the ready state without Playwright
- not yet done: VMP status in the signed release app, Netflix (not available to test, do not promise it in the release notes), Windows PC, `pola-web` FAQ and release notes (publish them with the release)

## Verification

Mac: typecheck, lint, 1285 unit tests, e2e 145 of 147, then the two stale theme tests fixed and `themes.spec` rerun green, EVS signature and `verify-pkg` on macOS and on a Windows package built on the Mac, and the ready flow in an unpackaged signed instance (one reload, Widevine granted). VMP Lab in the signed development build: `PLATFORM_SOFTWARE_VERIFIED` on UAT and production with H.264 and VP9, video visible; encrypted HEVC is refused. Spotify plays in the same build.

## Files

- `scripts/vmp.mjs`, `scripts/after-sign.mjs`, `scripts/vmp.test.ts` (created)
- `scripts/after-pack.mjs`, `scripts/release-build.mjs`, `scripts/release-config.mjs`, `electron-builder.yml`, `.github/workflows/release.yml`, `package.json`, `pnpm-lock.yaml` (modified)
- `src/features/drm/main/widevine.ts`, `src/features/drm/main/waiting-tabs.ts` and tests (created)
- `src/features/drm/main/index.ts`, `src/features/drm/main/platform.ts`, `src/features/drm/renderer/DrmWarningPage.tsx` (modified)
