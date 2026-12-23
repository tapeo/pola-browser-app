## Change

Added `.github/workflows/ci.yml` and split `pnpm release` into `verify`, `build <platform>` and `publish`, the first step towards releasing from GitHub Actions. `release.yml` does not exist yet.

## Decisions

- **`pnpm release` without a command is unchanged** (all three platforms from the Mac) and stays as the fallback.
- **`publish` must run with no `node_modules`** (`node scripts/release.mjs publish`): the job holding the update signing key installs no npm dependency. Keep `release*.mjs`, `dist.mjs` and `run-command.mjs` on Node built-ins and local imports.
- **Build records are per platform** (`release/Pola-<version>-build-<platform>.json`) and carry commit, update public key and hashes. The old single `-build.json` is no longer read.
- **`POLA_UPDATE_PUBLIC_KEY`** lets build and verify run without the private key. Where the private key is set, the two must match.
- **Actions tokens report no `permissions`**, so `assertCanPublish` refuses only an explicit `push: false`.
- **Windows:** `pnpm` is started through `cmd.exe /d /c` (`resolveCommand`).
- **Tests must pass on macOS, Linux and Windows.** A test of a macOS behaviour mocks the feature's `./platform`; macOS paths in `*.darwin.ts` use `path.posix`.
- **CI runs on branch pushes, not on tags** (`branches: ['**']`).
- **Actions are pinned to a SHA:** checkout v7.0.1, pnpm/action-setup v6.1.1, setup-node v7.2.0.

## Files

- `.github/workflows/ci.yml` (created)
- `scripts/release.mjs`, `release-build.mjs`, `release-manifest.mjs`, `release-manifest.d.mts`, `release-github.mjs`, `dist.mjs`, `check-licenses.mjs`, `check-tokens.mjs` (modified)
- `scripts/release-config.mjs`, `release-record.mjs`, `release-publish.mjs`, `run-command.mjs` with types and tests (created)
- `scripts/release-manifest.test.ts`, `release-github.test.ts`, `patch-dev-app.test.ts`, `docs/building.md` (modified)
- `src/features/drm/main/platform.darwin.ts`, `updater/main/engine.test.ts`, `license/main/vault.test.ts`, `license/main/vault.linux.test.ts`, `src/app/main/runtime-paths.test.ts` (modified)

## Verification

- Client (Apple Silicon): `typecheck`, `lint`, `vitest` (188 files, 1214 tests), `release.mjs --help`, `pnpm build` and unsigned `electron-builder` DMG.
- Client, simulated: the whole suite with `process.platform` set to `linux` (1214 passed); with `win32` and `path.win32`, only `runtime-paths`, `patch-dev-app`, drm `platform` and updater `engine` (30 passed).
- Not run: the workflow itself (needs a push), Windows and Linux, a real `build` or `publish`.
