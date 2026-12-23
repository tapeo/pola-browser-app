## Change

Pola runs on the standard Electron `45.8.2` instead of the castLabs build `45.5.0+wvcus`, to get a newer Chromium with its security fixes. Pola never shipped Widevine, so DRM video stays unsupported as before.

## Decisions

- **Why.** The castLabs fork trails Electron releases, so Chromium patches arrive late. The standard build is on npm and is updated within days of Chromium.
- **Version pinned exactly** in `package.json` and `electron-builder.yml` (`electronVersion`).
- **Linux/Windows downloads** in `scripts/release-build.mjs` now use the default Electron releases; the `ELECTRON_MIRROR` constant and the `mirrorOptions` line are gone. Checksums still come from `electron/checksums.json`.
- **`patches/electron-chrome-extensions@4.10.0.patch` untouched** and still applies.
- No version bump in this change: `package.json` is at 1.4.0, not released yet. The owner decides whether it goes in 1.4.0 or 1.4.1 and adds a line to the release notes.

## Files

- `package.json`, `pnpm-lock.yaml`, `electron-builder.yml`, `scripts/release-build.mjs`, `scripts/generate-notices.mjs`, `THIRD_PARTY_NOTICES.md`
- `docs/building.md`, `compatibility.md`, `architecture.md`, `features.md`

## Verification

- Client (Apple Silicon): `pnpm install`, `typecheck`, `lint` (licenses, tokens), `vitest` (185 files, 1203 tests), `build`.
- `pnpm e2e` with `POLA_GOOGLE_CLIENT_ID` set (the cloud-sync spec needs a configured client): 118 of 119 passed. `web-push › a push reaches the worker with no page open, and survives a restart` failed once in the full run and passed 3 of 3 when the spec was repeated alone: a flake under load.
- Not run: packaged builds on the three OSes, passkeys (need a signed build), a real `pnpm release`.
