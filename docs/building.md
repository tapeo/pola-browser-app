# Building Pola from source

Pola is source-available under PolyForm Shield 1.0.0. You can clone the repository, read the code and build your own copy for permitted purposes. Official signed and notarized builds are sold at [polabrowser.com](https://polabrowser.com) and include the features listed at the end of this page.

## Requirements

- macOS on Apple Silicon, Windows 10/11 (x64) or Linux x64 (Ubuntu 22.04+, Debian 12+ or current Fedora)
- Node.js 22.12 or later
- pnpm

## Development and local build

```bash
pnpm install
pnpm dev          # development, runs as Pola Dev
pnpm build        # build into out/
pnpm typecheck    # two tsconfigs: main/preload and renderer
pnpm lint         # ESLint with feature boundaries + license check
pnpm test         # unit tests (vitest)
pnpm e2e          # Playwright Electron tests, windows hidden (focus and PiP tests skipped)
pnpm e2e:headed   # Playwright Electron tests with visible windows
pnpm app install  # build the arm64 DMG and install it into /Applications
pnpm app clean    # open an isolated app copy with a fresh profile
```

`pnpm install` builds the native WebAuthn addon when possible and patches the Electron dev bundle. Without signing variables, `pnpm dev` runs as an unsigned `Pola Dev` (`com.polabrowser.pola.dev`) in `~/Library/Application Support/Pola Dev`, with its own `Pola Dev Safe Storage` keychain item, so it can run alongside an installed `/Applications/Pola.app` without touching its cookies, logins or data. `POLA_USER_DATA` overrides the directory for tests and `pnpm app clean`.

The local DMG from `pnpm app install` is not notarized. It is signed with the Developer ID Application certificate in your login keychain when there is exactly one; this keeps a stable signature for the `Pola Safe Storage` keychain item, so macOS does not ask for the keychain password on every reinstall. To choose a certificate when several are installed, set `POLA_SIGN_IDENTITY` to its full name (as shown by `security find-identity -v -p codesigning`). Set `POLA_SIGN_IDENTITY=-` to force an ad-hoc signature. Without a Developer ID certificate, `scripts/dist.mjs` falls back to the ad-hoc signature and prints why. On first launch, right-click the app and choose Open, or run `xattr -dr com.apple.quarantine /Applications/Pola.app`.

### Testing in a clean environment

`pnpm app clean` opens Pola from an isolated copy with a separate user data directory, so you can try onboarding, import from Safari or a fresh first launch without touching `/Applications/Pola.app`, the running app or `~/Library/Application Support/Pola`:

```bash
pnpm app clean               # copy the app and open it with a new profile
pnpm app clean --keep        # reuse the clean profile from the previous run
pnpm app clean --app <path>  # copy a specific Pola.app
pnpm app clean --dmg <path>  # mount a DMG read-only and copy Pola.app from it
```

If no local build exists yet, run `pnpm app install` first or pass `--app` or `--dmg`.

The script copies the app bundle to `~/Library/Application Support/Pola Clean/Pola.app`, launches it with `POLA_USER_DATA=~/Library/Application Support/Pola Clean/profile` and leaves the quarantine attribute untouched. Without `--keep` it deletes that profile before launching, so onboarding starts from scratch; it refuses to launch while the clean copy is already running. By default it takes the app from `release/mac-arm64/Pola.app`, then the latest `release/Pola-*-arm64.dmg`, then `/Applications/Pola.app`.

This isolates app data only. Keychain entries, macOS permissions (camera, microphone, Full Disk Access for Safari import, Files & Folders for other browser data) and `NSUserDefaults` are still shared with your macOS user, and a local copy is not quarantined. To test a real first installation, including Gatekeeper and permission prompts, download the DMG from polabrowser.com and install it in a separate macOS standard user or on a clean Mac; do not run `pnpm app install` for that test because it removes the quarantine attribute.

### Windows packaging and code signing

On Windows, run `pnpm build && node scripts/dist.mjs --win` to produce the NSIS installer (`release/Pola-<version>-x64-Setup.exe`). `resources/installer.nsh` registers Pola under `StartMenuInternet` and `RegisteredApplications` so Windows Default Apps (`ms-settings:defaultapps?registeredAppUser=Pola`) recognizes it.

`scripts/dist.mjs` supports two Windows Authenticode signing modes:

- **Azure Trusted Signing** (recommended for official releases): set `AZURE_SIGN_ENDPOINT`, `AZURE_SIGN_ACCOUNT`, `AZURE_SIGN_CERT_PROFILE`, `AZURE_SIGN_PUBLISHER` (and optionally `AZURE_SIGN_TIMESTAMP_URL`), together with standard Azure Entra ID credentials (`AZURE_TENANT_ID`, `AZURE_CLIENT_ID`, `AZURE_CLIENT_SECRET`).
- **PFX / SignTool**: set `WIN_CSC_LINK` (or `CSC_LINK`) and `WIN_CSC_KEY_PASSWORD` (or `CSC_KEY_PASSWORD`).

Without signing credentials, `scripts/dist.mjs` builds an unsigned local NSIS installer.

### Linux packaging

On Linux x64, run `pnpm build && node scripts/dist.mjs --linux` to produce `release/Pola-<version>-x64.deb`, `release/Pola-<version>-x64.rpm` and `release/Pola-<version>-x64.AppImage`. The `.deb` and `.rpm` packages install under `/opt/Pola`, add the `pola` launcher in `/usr/bin`, a desktop entry named `com.polabrowser.pola.desktop`, icons, `http`/`https` and `text/html` handlers, and on Ubuntu 24+ an AppArmor profile that allows user namespaces so Chromium keeps its sandbox. Building the `.rpm` target needs `rpmbuild` (`rpm` on Debian/Ubuntu, `rpm-build` on Fedora); on the Mac install it with `brew install rpm`. Building from source on the Mac for Linux is done by `pnpm release --local`, which downloads the Linux Electron build for the selected feed.

The AppImage starts from `resources/AppRun`, not from electron-builder's own launcher, which adds `--no-sandbox` by itself when user namespaces are restricted. `patches/app-builder-lib@26.18.0.patch` puts it in the package and fails the build if it is missing: carry the patch over when updating electron-builder. `toolsets.appimage` selects the static runtime, which does not need `libfuse2`.

## Cloud Sync (Google Drive)

The app carries no Google credentials. It signs in through a small service that holds the Google client ID and secret: official builds use `https://polabrowser.com/api/oauth/google`, set by `scripts/release-build.mjs`. Builds from source have none, and Settings › Cloud sync disables Sign in.

To enable it, run your own service with your own Desktop OAuth client (Google Cloud Console, with the Drive API enabled) and set its address:

```bash
export POLA_SYNC_AUTH_URL="https://example.com/api/oauth/google"
```

`electron.vite.config.ts` inlines it into the main bundle at build time. In dev and E2E the variable also overrides the baked value at runtime, and `pnpm dev` loads `~/.config/pola/google.env` when that file exists. The address must be HTTPS, or HTTP on `127.0.0.1`.

The service answers two requests:

| Request | Parameters | Answer |
| --- | --- | --- |
| `GET <url>/authorize` | `redirect_uri` (the app's loopback server), `code_challenge` (PKCE S256), `state` | Redirect to Google with the client ID, the `drive.file`, `openid`, `email` and `profile` scopes, `access_type=offline` and `prompt=consent` |
| `POST <url>/token` (form) | `grant_type=authorization_code` with `code`, `code_verifier`, `redirect_uri`, or `grant_type=refresh_token` with `refresh_token` | Google's token response, after adding the client ID and secret |

The app signs the user out only on `{ "error": "invalid_grant" }`. Any other error status leaves the session in place. Profile, token revocation and Drive calls go from the app straight to Google.

Settings › Cloud sync also asks for an encryption passphrase (AES-256-GCM, scrypt): the same passphrase on each device decrypts the Drive copy, and Pola keeps a copy locally in `safeStorage`.

## Update notices (official builds)

Builds from source do not include the vendor's update feed or signing key, so `resolveUpdaterCapability()` marks them as `self_built` and the updater makes no network requests. To produce a build with the official update channel, set at build time:

```bash
export POLA_UPDATE_FEED_URL="https://polabrowser.com/updates/v1/mac-arm64/latest.json"
export POLA_UPDATE_PUBLIC_KEY="<base64 raw Ed25519 public key>"   # output of update-manifest.mjs keygen
export POLA_BUILD_VERSION="1010"                                 # must match electron-builder buildVersion
```

`electron.vite.config.ts` inlines them into the main bundle. Any packaged build with both values checks the feed, signed or not. Pola only shows a notice that links to the download page. For Windows builds, point `POLA_UPDATE_FEED_URL` at `https://polabrowser.com/updates/v1/win-x64/latest.json`; for Linux builds point it at `https://polabrowser.com/updates/v1/linux-x64/latest.json`. The manifest needs `minMacOS` for Mac users to see the release, `minWindows` (e.g. `"10.0.19041"`) for Windows users and `minLinux` (e.g. `"5.15"`) for Linux users. Without `minLinux`, Linux builds treat the release as up to date. `pnpm release` sets these variables, signs the manifest and uploads it, see [Publishing a release](#publishing-a-release). In dev and E2E, `POLA_UPDATE_FEED_URL` and `POLA_UPDATE_PUBLIC_KEY` override the baked values at runtime.

## Continuous integration

`.github/workflows/ci.yml` runs on every push to `main`, on macOS (Apple Silicon), Windows and Linux: install, typecheck, lint, unit tests, build and an unsigned package. It uses no secrets and uploads nothing. E2E tests are not included.

## Publishing a release

The vendor's Mac (Apple Silicon) builds all three platforms, signs macOS and publishes one GitHub Release for them. Building Windows and Linux on GitHub is a manual alternative. The Developer ID certificate, the Apple API key and the update signing key stay on the Mac.

1. Bump `version` in `package.json` and `buildVersion` in `electron-builder.yml`.
2. Write `release-notes/<version>.md`. The whole file becomes the GitHub release text; its `- ` lines are the notes shown in the app.
3. Commit and push to `main`. The push runs only `ci.yml` and starts no release build.
4. On the Mac, with a clean copy on the release commit, the same as `main` on GitHub, run `pnpm release --local` in Terminal with the login keychain unlocked. It does not work over SSH while the keychain is locked. Do not push to `main` until it finishes.

To build Windows and Linux on GitHub instead, start `.github/workflows/release.yml` with **Run workflow** on `main` in the Actions page and approve the `release` environment, then run `pnpm release` on the Mac. The workflow runs typecheck, lint, unit tests and `verify`, then builds Windows and Linux. It needs the two EVS secrets described below.

`pnpm release` stops before building if the configuration, the signing identity, the Apple credentials, the version or the commit is wrong. The version is compared with the latest published release in the GitHub releases Atom feed, including pre-releases, using that release's `latest.json`. With `--local` it runs typecheck, lint and unit tests and builds Windows and Linux itself; without it, it waits for the workflow run of this commit and downloads and checks its Windows and Linux files. Then it builds, signs and notarizes the macOS app and DMG, signs `latest.json`, uploads everything to a draft and publishes it. A stable release waits until GitHub and polabrowser.com serve the new manifest; a pre-release waits until its `latest.json` asset is downloadable from its tag. Without `--local`, a later push to `main` does not stop it, as long as `main` still contains the commit. E2E tests are not included: run `pnpm e2e` before a release.

If the workflow failed or its files are older than 7 days, run it again from the Actions page.

The Windows job signs with castLabs VMP and needs two secrets, `EVS_ACCOUNT_NAME` and `EVS_PASSWD`, in a GitHub environment named `release`; limit that environment to the `main` branch (Settings › Environments). They are passed only to the Windows build step. The update public key and the push server address are public and written in the workflow: changing the update key means changing them there too.

Do not start a release by creating a GitHub release or a tag: the site and the app read the newest entry of the releases feed, which would have no `latest.json`.

| Option | Effect |
| --- | --- |
| `--draft` | Upload, but leave the release as a draft; `pnpm release publish` then publishes it without building |
| `--prerelease` | Publish as a pre-release, like the alpha releases, without making it the latest stable release |
| `--local` | Build all three platforms on the Mac, without the workflow |
| `--build-only` | Build all three platforms into `release/` without touching GitHub; uncommitted changes are allowed |
| `--reuse-build` | Same as `publish` |
| `--skip-checks` | With `--local` or `--build-only`, skip typecheck, lint and unit tests |

The release can also run one step at a time. Each step asks only for the variables it uses:

| Command | What it does | Variables |
| --- | --- | --- |
| `pnpm release verify` | Checks version, build number, notes and commit | `GITHUB_TOKEN`, update public key |
| `pnpm release build mac` | Builds, signs and notarizes the macOS app, on a Mac only | Apple signing and notary, push server, update public key, EVS credentials |
| `pnpm release build win` / `build linux` | Builds one platform | Push server, update public key, and EVS credentials for `win` |
| `node scripts/release.mjs publish` | Checks the three builds, signs `latest.json`, uploads and publishes; needs no `node_modules` | `GITHUB_TOKEN`, `POLA_UPDATE_SIGNING_KEY` |

`build` does not run typecheck, lint or tests. It writes `release/Pola-<version>-build-<platform>.json` with the commit, the update public key and the file hashes. `publish` refuses a build made from another commit, with another key or changed afterwards, so copy the artifacts and these records into `release/` before running it. It accepts `--draft` and `--prerelease`. The update public key is `POLA_UPDATE_PUBLIC_KEY` (not a secret); where `POLA_UPDATE_SIGNING_KEY` is set it is derived from it, and the two must match.

An interrupted run leaves a draft at most: the next run empties it and uploads again. A published release is never changed.

| Asset | Used by |
| --- | --- |
| `Pola-<version>-arm64-mac.zip` | Automatic updates of macOS versions up to 1.0.4 (`artifact` in the manifest) |
| `Pola-<version>-arm64.dmg` | Download page (`dmg`) |
| `Pola-arm64.dmg` | Same DMG under a stable name, for `releases/latest/download/Pola-arm64.dmg` |
| `Pola-<version>-x64-Setup.exe` | Download page (`windows`) |
| `Pola-<version>-x64.deb` | Download page and `linux` in the manifest |
| `Pola-<version>-x64.rpm` | Download page and `linuxRpm` in the manifest |
| `Pola-x64.AppImage` | Download page and `linuxAppImage` in the manifest. The name has no version, so an update keeps the path that the AppArmor profile allows. Carries the AppImage update information in `.upd_info` |
| `Pola-x64.AppImage.zsync` | AppManager and AppImageUpdate, published beside the stable AppImage |
| `latest.json` | Update feed and download page, uploaded last |

The feeds on polabrowser.com serve the `latest.json` of the newest GitHub release, pre-releases included (`app/updates` in the landing site), so never publish a GitHub Release by hand without `latest.json`.

Configuration is read from the environment and from `~/.config/pola/release.env`, as plain `NAME=value` lines with absolute paths:

- `GITHUB_TOKEN`: fine-grained token for this repository with Contents read and write and Actions read-only
- `POLA_SIGN_IDENTITY`, `POLA_PROVISIONING_PROFILE`, `POLA_RELEASE_ENTITLEMENTS`
- `APPLE_API_KEY` (path to the `.p8` file), `APPLE_API_KEY_ID`, `APPLE_API_ISSUER`
- `POLA_UPDATE_SIGNING_KEY`: path to the private key made by `node scripts/update-manifest.mjs keygen --out <dir>`. It must be the key that signed the published manifest, otherwise installed copies reject the update
- `POLA_PUSH_SERVER_URL`: `wss://push.services.mozilla.com/`
- `EVS_ACCOUNT_NAME`, `EVS_PASSWD`, and `EVS_PYTHON` when `castlabs-evs` is in a virtualenv: see [DRM](#drm)

The Windows installer built by the workflow is not signed. With `--local`, it is unsigned unless the PFX variables above are set. Azure Trusted Signing needs Windows and does not work from the Mac. Linux packages are unsigned; building the `.rpm` needs `rpmbuild` (`brew install rpm` on the Mac) and the AppImage `.zsync` needs `zsyncmake` (`brew install zsync` on the Mac).

## Native passkeys and iCloud Passwords in development

Native browser passkeys and Apple's `PasswordManagerBrowserExtensionHelper` need a Developer ID provisioning profile with the `com.apple.developer.web-browser.public-key-credential` capability, plus a release entitlements plist containing your team identifier and keychain access group. If you have your own Apple Developer account, set:

```bash
export POLA_SIGN_IDENTITY="Developer ID Application: Your Name (YOURTEAMID)"
export POLA_TEAM_ID="YOURTEAMID"
export POLA_BUNDLE_ID="com.example.pola"              # must match your App ID and profile
export POLA_PROVISIONING_PROFILE="/path/outside/repo/profile.provisionprofile"
export POLA_RELEASE_ENTITLEMENTS="/path/outside/repo/entitlements.mac.release.plist"
```

With all of these set, `scripts/patch-dev-app.mjs` embeds the provisioning profile and signs the dev bundle with Hardened Runtime. Missing variables or `POLA_DEV_SIGN=0` keep the unsigned `com.polabrowser.pola.dev` fallback.

## Web Push test bench

`node scripts/push-demo.mjs` serves a page on `http://127.0.0.1:8765/` that subscribes to Web Push and a server that sends real pushes (VAPID, aes128gcm) through the push service the browser chose. Open the page in Pola, press Subscribe, then Send now, Send in 15 s (to test with the tab out of view or closed), Send without data, or Send 3 (same tag). `PORT` changes the port; the VAPID key is kept in the system temp directory so a subscription survives a restart of the script.

A packaged build has no push server unless one is given: run it with `POLA_PUSH_SERVER_URL=wss://push.services.mozilla.com/` (an empty value turns Web Push off), or build with the same variable set. `POLA_PUSH_DEBUG=1` prints each step of a push without its content. An unsigned dev app is refused by macOS notifications; sign it with `POLA_SIGN_IDENTITY` to see the banners.

## DRM

Pola uses the [castLabs Electron build](https://github.com/castlabs/electron-releases) (`+wvcus`), which downloads Widevine at runtime. Protected video plays on macOS and Windows only when the package is VMP-signed with castLabs EVS, a free service that needs an account.

```bash
python3 -m venv ~/.venvs/evs && ~/.venvs/evs/bin/pip install castlabs-evs==1.3.4
~/.venvs/evs/bin/python -m castlabs_evs.account signup   # or reauth
export EVS_ACCOUNT_NAME="..." EVS_PASSWD="..." EVS_PYTHON="$HOME/.venvs/evs/bin/python"
```

- **macOS**: `scripts/after-pack.mjs` flips the Electron fuses, then signs, before Apple `codesign`.
- **Windows**: `scripts/after-sign.mjs` signs in `afterSign`, after the executable's resources and any Authenticode signature are written.
- **Linux**: nothing to sign.

Without `EVS_ACCOUNT_NAME` and `EVS_PASSWD`, packaging skips the signature with a message. `pnpm release` requires them for macOS and Windows and fails when `verify-pkg` rejects the built app. EVS accepts only the fuse set in `ELECTRON_FUSES` and official castLabs builds. For `pnpm dev`, sign the development copy once after each install with `python -m castlabs_evs.vmp sign-pkg node_modules/electron/dist`.

Upgrading Electron means taking the next castLabs release, which follows the official one with a delay, then updating `package.json`, the lockfile and `electronVersion` together.

## Official build differences

Official builds from [polabrowser.com](https://polabrowser.com) are signed with the vendor's Developer ID and notarized, include native iCloud Passkeys and iCloud Passwords, Google Drive sign-in and the update channel. They are sold through Dodo Payments: the first launch starts a 7-day free trial, then Settings › License activates the key from the purchase email and shows a notice when the trial ends. The same trial and license check are in every build for transparency; after the trial Pola only shows a notice and does not block browsing. Development builds use the Dodo test server (`POLA_LICENSE_SERVER=live` switches to production).

## Benchmarks

The repository includes a macOS benchmark suite comparing Pola, Ardia and Google Chrome, with a reproducible HTML report:

```bash
pnpm bench              # standard run
pnpm bench -- --quick   # quick smoke run
pnpm bench:report bench-results/<run>/results.json
```

See [bench/README.md](../bench/README.md) for requirements, suites and fairness rules.

## Verified versions

| Component | Version |
|---|---|
| Electron (castLabs ECS) | `v45.5.0+wvcus` (Electron 45.5.0) |
| electron-chrome-extensions | 4.10.0 |
| electron-chrome-web-store | 0.13.0 |
| electron-vite / vite | 6.0.0 / 8.4.4 |
| React | 19.3.x |
| zod | 4.x |
| TypeScript | 5.9.x |
