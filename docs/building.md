# Building Pola from source

Pola is source-available under PolyForm Shield 1.0.0. You can clone the repository, read the code and build your own copy for permitted purposes. Official signed and notarized builds are sold at [polabrowser.com](https://polabrowser.com) and include the features listed at the end of this page.

## Requirements

- macOS on Apple Silicon, or Windows 10/11 (x64)
- Node.js 22.12 or later
- pnpm

## Development and local build

```bash
pnpm install
pnpm dev          # development, runs as Pola Dev
pnpm typecheck
pnpm lint
pnpm test
pnpm build        # build into out/
pnpm app install  # build the arm64 DMG and install it into /Applications
```

`pnpm install` builds the native WebAuthn addon when possible and patches the Electron dev bundle. Without signing variables, `pnpm dev` runs as an unsigned `Pola Dev` (`com.polabrowser.pola.dev`) in `~/Library/Application Support/Pola Dev`.

The local DMG from `pnpm app install` is ad-hoc signed and is not notarized. On first launch, right-click the app and choose Open, or run `xattr -dr com.apple.quarantine /Applications/Pola.app`. If you have a Developer ID Application certificate in your login keychain, set `POLA_SIGN_IDENTITY` (the full identity name shown by `security find-identity -v -p codesigning`) to sign the local DMG with it; this keeps a stable signature for the `Pola Safe Storage` keychain item. `scripts/dist.mjs` falls back to the ad-hoc signature when the variable is unset.

### Windows packaging and code signing

On Windows, run `pnpm build && node scripts/dist.mjs --win` to produce the NSIS installer (`release/Pola-<version>-x64-Setup.exe`). `resources/installer.nsh` registers Pola under `StartMenuInternet` and `RegisteredApplications` so Windows Default Apps (`ms-settings:defaultapps?registeredAppUser=Pola`) recognizes it.

`scripts/dist.mjs` supports two Windows Authenticode signing modes:

- **Azure Trusted Signing** (recommended for official releases): set `AZURE_SIGN_ENDPOINT`, `AZURE_SIGN_ACCOUNT`, `AZURE_SIGN_CERT_PROFILE`, `AZURE_SIGN_PUBLISHER` (and optionally `AZURE_SIGN_TIMESTAMP_URL`), together with standard Azure Entra ID credentials (`AZURE_TENANT_ID`, `AZURE_CLIENT_ID`, `AZURE_CLIENT_SECRET`).
- **PFX / SignTool**: set `WIN_CSC_LINK` (or `CSC_LINK`) and `WIN_CSC_KEY_PASSWORD` (or `CSC_KEY_PASSWORD`).

Without signing credentials, `scripts/dist.mjs` builds an unsigned local NSIS installer.

## Cloud Sync (Google Drive)

Builds from source do not include the vendor's Google OAuth client. Create your own Desktop OAuth client in Google Cloud Console and enable the Drive API, then set:

```bash
export POLA_GOOGLE_CLIENT_ID="your-client-id.apps.googleusercontent.com"
export POLA_GOOGLE_CLIENT_SECRET="your-client-secret"
```

Both values can be set at runtime as overrides or at build time: `electron.vite.config.ts` inlines `POLA_GOOGLE_CLIENT_ID` and `POLA_GOOGLE_CLIENT_SECRET` into the main bundle (`__POLA_GOOGLE_CLIENT_ID__` / `__POLA_GOOGLE_CLIENT_SECRET__`), so a packaged build works without environment variables. With no client id, Settings › Cloud sync disables Sign in. The OAuth redirect uses a local loopback server (`127.0.0.1`) and the `drive.file`, `openid`, `email` and `profile` scopes.

## Automatic updates (official builds)

Builds from source do not include the vendor's update feed or signing key, so `resolveUpdaterCapability()` marks them as `self_built` and the updater makes no network requests. To produce a build with the official update channel, set at build time:

```bash
export POLA_UPDATE_FEED_URL="https://polabrowser.com/updates/v1/mac-arm64/latest.json"
export POLA_UPDATE_PUBLIC_KEY="<base64 raw Ed25519 public key>"   # output of update-manifest.mjs keygen
export POLA_BUILD_VERSION="1010"                                 # must match electron-builder buildVersion
```

`electron.vite.config.ts` inlines them into the main bundle. On macOS only Developer ID signed bundles in `/Applications` reach `ready`; on Windows only Authenticode-signed builds reach `ready` (the updater verifies the Ed25519 manifest, SHA-256 checksum, and matching Authenticode signer thumbprint before launching the NSIS installer silently with `/S --updated --force-run`). For Windows releases, point `POLA_UPDATE_FEED_URL` at `https://polabrowser.com/updates/v1/win-x64/latest.json`, specify `minWindows` (e.g. `"10.0.19041"`) in the manifest payload, and sign with `--artifact Pola-<version>-x64-Setup.exe`. Release artifacts are uploaded with `scripts/update-manifest.mjs`:

```bash
node scripts/update-manifest.mjs keygen --out /secure/pola-update-keys
node scripts/update-manifest.mjs sign --input manifest.json --zip Pola-1.0.2-arm64-mac.zip \
  --url https://github.com/tapeo/pola-browser-app/releases/download/v1.0.2/Pola-1.0.2-arm64-mac.zip \
  --key /secure/pola-update-keys/update-private.pem --out latest.json
node scripts/update-manifest.mjs verify --input latest.json --public-key /secure/pola-update-keys/update-public.key
```

The payload may also carry an optional `dmg` object (`url`, `sha256`, `size`) filled by `--dmg` / `--dmg-url`, used by the website to show the current version and DMG checksum; the updater ignores it. Each release should also upload the DMG under the stable asset name `Pola-arm64.dmg` (a copy of `Pola-<version>-arm64.dmg`), so the site can link `releases/latest/download/Pola-arm64.dmg` without hardcoding a version. The ZIP must be created after signing, notarizing and stapling the app: `ditto -c -k --sequesterRsrc --keepParent Pola.app Pola-<version>-arm64-mac.zip`. Publish GitHub Release assets in the order draft → ZIP → `latest.json` → publish, and never create a non-prerelease GitHub Release without `latest.json` (the feed redirect `polabrowser.com/updates/v1/mac-arm64/latest.json` → `github.com/tapeo/pola-browser-app/releases/latest/download/latest.json`, in `next.config.ts` of the landing site, points at the latest release). In dev and E2E, `POLA_UPDATE_FEED_URL` and `POLA_UPDATE_PUBLIC_KEY` override the baked values at runtime.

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

## Widevine DRM

Widevine content needs castLabs VMP signing at packaging time. Install the EVS client in a virtualenv (`python3 -m venv evs-venv && evs-venv/bin/pip install castlabs-evs`), create or log in to a free EVS account (`evs-venv/bin/python -m castlabs_evs.account signup` or `reauth`), then set `EVS_ACCOUNT_NAME`, `EVS_PASSWD` and `EVS_PYTHON` (path to that virtualenv's `python`, default `python3` on macOS or `python` on Windows).

- **macOS**: `scripts/vmp-sign.mjs` flips Electron fuses and runs `python -m castlabs_evs.vmp -n sign-pkg <appOutDir>` in `afterPack`, before Apple `codesign`.
- **Windows**: `scripts/vmp-sign.mjs` flips Electron fuses in `afterPack` (before `resedit` and Authenticode signing), and `scripts/vmp-sign-win.mjs` runs `castlabs_evs.vmp -n sign-pkg <appOutDir>` in `afterSign` so the `.sig` sidecars cover the final, signed PE binaries before NSIS packages them.

Without EVS credentials the hook skips VMP signing and DRM sites do not play; the rest of the browser still works.

## Official build differences

Official builds from [polabrowser.com](https://polabrowser.com) are signed with the vendor's Developer ID and notarized, include native iCloud Passkeys and iCloud Passwords, Widevine VMP signing, the official Google Drive OAuth client and the update channel. They are sold through Dodo Payments: the first launch starts a 7-day free trial, then Settings › License activates the key from the purchase email and shows a notice when the trial ends. The same trial and license check are in every build for transparency; after the trial Pola only shows a notice and does not block browsing. Development builds use the Dodo test server (`POLA_LICENSE_SERVER=live` switches to production). The private release pipeline used to produce them is not part of this repository.
