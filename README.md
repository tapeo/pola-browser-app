# Pola Browser

A minimal Chromium-based browser for macOS, Windows and Linux, with spaces, folders, pinned tabs, isolated profiles, a fixed-URL side panel, media controls, Picture-in-Picture, Chrome extensions and downloads.

Project site: `polabrowser.com`.

License: **source-available** under **PolyForm Shield 1.0.0** (see `LICENSE`). Official signed builds are sold under the commercial license in `EULA.md`. Pola is not OSI open source: the source is public for transparency and personal builds, and competing products are not permitted. "Pola" and the Pola logo are reserved marks (see `TRADEMARK.md`).

## Get Pola

- **Official build (recommended):** buy Pola at [polabrowser.com](https://polabrowser.com). The macOS build is signed, notarized and includes native iCloud Passkeys and iCloud Passwords. Windows comes as an x64 installer and Linux as x64 `.deb` and `.rpm` packages. All official builds include the official Google Drive sync client and updates.
- **Build from source:** developers can clone this repository and build their own copy following [docs/building.md](docs/building.md). The full browser UI works; notarization, restricted Apple entitlements and the built-in Google OAuth client are not included.

## Platform support

- **macOS**: Apple Silicon, macOS 13 or later.
- **Windows**: x64, Windows 10 (build 19041) or later.
- **Linux**: x64, Ubuntu 22.04 or later, Debian 12 or later and current Fedora, with GNOME or KDE on Wayland or X11. Packages are `.deb` and `.rpm`; there is no AppImage.
- **Linux limits**: no iCloud Passkeys, iCloud Passwords or Safari import, and no Arc import. Without a keyring available to Electron (`basic_text` safeStorage backend) Cloud sync does not save the Google sign-in or passphrase and the license key is stored in `license.key` with `0600` permissions. Pola never loads Widevine or PlayReady components on any platform; Linux packages also carry no VMP signing, which some DRM services require.
- **Window chrome**: macOS uses traffic lights and sidebar vibrancy; Windows and Linux use a hidden title bar with native window controls that follow the desktop layout (left or right side). Themes with `vibrancy: false`, opaque window materials and `--backdrop: opaque` apply the opaque background.

## Features

- **Chromium**: Electron 45 (castLabs ECS build `v45.5.0+wvcus`).
- **Sidebar** on the left, resizable, with the address field (⌘L or a click opens the New tab panel with the current URL selected), back/forward/reload and extension icons.
- **Touchpad navigation**: swipe left or right with two fingers on the trackpad to go back or forward in the tab's history. A horizontal scroll inside the page is left to the page; past the left or right edge the swipe becomes history navigation.
- **Address field suggestions**: while typing in the New tab panel, a minimal list of the profile's past search queries and visited sites appears below the field, ranked by match quality, typing count and recency. It shows up to six rows, works with ↑/↓/Enter, can be turned off in Settings › Search and cleared per all profiles from there. Data stays local (`suggestions.json`), isolated per profile and filtered off non-web schemes, tracking parameters and sensitive query parameters. Search engine result pages (Google, DuckDuckGo, Bing, custom) are recognised to save queries instead of result pages.
- **Statistics**: Settings › Statistics shows time spent and visits per site for today, the last 7 days or the last 30 days, as a compact dashboard with daily bars and up to eight top sites. Time counts only while the active tab shows a web page, Pola is the frontmost window and the Mac has been idle for less than two minutes (a tab playing audio keeps counting). Data stays local in `statistics.json`, grouped by site and kept for 30 days per profile, independent of address field suggestions. A switch pauses recording and Clear statistics asks for confirmation before removing data.
- **History**: Settings › History shows the pages you visited, per profile, grouped by day with title, host, favicon, time and profile emoji. Search filters and Show more paginates. Clicking a row opens the page in a new tab; × removes one entry; Clear… removes the last hour, today or all time after a confirmation and also clears matching address field suggestions. Data stays local in `history.json` for 90 days (up to 5000 entries per profile), and a switch turns recording off without deleting existing entries.
- **Spaces**: each space has its own set of tabs and its own default profile, and remembers its active tab. Shortcuts ⌃1…⌃9.
- **Pinned tabs per space** and **essential tabs** (pinned tabs shown in every space): the essentials sit in a single horizontal, scrollable row of story-style circles under the address field, fixed while the tab list scrolls, with the active tab ringed in the accent color. Drag a tab onto the row to make it essential, or a circle onto the pinned or regular list to remove it; middle-click unloads a circle. Circles show a speaker badge when playing audio and the profile's emoji for another profile; right-clicking a circle opens the same context menu as other tabs: Reset to pinned URL and Use current page as pinned URL, then Mute, Picture-in-Picture, Change profile and Reload icon, then Pin to space and Remove from essentials, then Unload and Close.
- **Folders** of pinned tabs that expand and collapse, with drag and drop between sections, folders and space icons.
- **Profiles**: each profile is a separate persistent partition (`persist:profile-<id>`), so cookies, storage, cache, service workers, permissions and extensions stay isolated. Several profiles can be active at once in the same window.
- **Private browsing**: private is a per-tab state, not a profile and not a separate space. Right-click a regular tab and toggle Private tab to reload it in an in-memory session (the original profile is restored when you turn it off); pinned and essential tabs offer Open in a private tab, which opens a private copy. ⌘T opens the New tab panel with a Private switch next to the profile chip (⇧⌘N on macOS, Ctrl+Shift+N on Windows and Linux, opens it already on; pressing it again while the panel is open toggles the switch without losing the typed text). All private tabs share one in-memory partition with isolated cookies, storage, cache and service workers; the session is destroyed when the last private tab closes or is turned back to a normal profile, so a new private session starts empty. Private activity is never written to history, address-field suggestions, statistics, downloads history or cloud sync; permissions last only for the private session and are not saved. Downloads work as usual and stay on disk, while their list entries disappear when the session ends. A purple mask marks private tabs, the address chip and the New tab panel.
- **New tab panel**: ⌘T, ⌘L or a click on the sidebar address field opens a New tab panel over the page, with the address field, the profile chip ("Open in") and a Private switch. ⌘L and the click open the same panel in edit mode with the current tab's URL prefilled and selected, and Enter navigates the current tab instead of opening a new one. Enter opens the tab in new tab mode; Esc, a click outside or ⌘T again close it without creating anything. With the address field empty the panel lists the other open tabs, most recently used first, so ↓ and Enter switch to one without typing; typing replaces the list with the address suggestions. When a space has no active tab the panel opens by itself. The "Change profile" entry in the tab context menu recreates the tab in another profile.
- **Welcome setup**: the first launch opens a four-step window: import spaces, folders and tabs from Zen Browser (and Arc where available) and bookmarks from Chrome (and Safari on macOS), pick a theme, add extensions, and make Pola your default browser with a sample of what Settings › Statistics shows. Every step takes effect right away and can be skipped; skipping or closing the window keeps it closed, quitting while it is open shows it again, and existing users with data do not see it automatically. It can be replayed from Settings › General (Show welcome) or Pola › Show welcome.
- **Fixed-URL side panel** (⌘⇧E or the panel button at the top of the sidebar): a page of your choice on the right, kept loaded even when hidden, with a Home / Back / Reload / Close header. Drag a tab from the sidebar or the New tab panel onto the side panel to show it there, or onto the central browser to open it as the main tab; with the panel closed, dragging a tab to the right edge opens the panel and docks it there. Set it up in Settings › Side panel.
- **Media controls in the style of Zen**: a speaker icon on playing tabs mutes them on click. When a tab playing audio or video is not visible, a bar at the bottom of the sidebar shows artwork, title and artist from MediaSession, with previous, play/pause, next (only when the page supports them), mute, PiP and close. The bar follows a per-tab media session: it opens after about 1 second of audible playback, ignores media shorter than 3 seconds (not live streams), stays visible through pause and between tracks, and hides while the tab is active, in Picture-in-Picture or in HTML full screen, reappearing 500 ms after leaving the playing tab. Muted autoplay videos do not open it, private tabs never use remote artwork, and the close button hides only the banner for the whole session, leaving playback running and the tab open.
- **Picture-in-Picture** (⌥⌘P or the button in the bar) and HTML5 full screen.
- **Unloaded tabs**: ⌘W unloads pinned and essential tabs (they stay in the sidebar, grayed out) and closes unpinned ones; ⌘⇧T reopens the last closed tab. Unloading a pinned or essential tab resets it to its pinned URL: clicking it again loads that page fresh. At startup tabs keep their last page, and only the active tab loads. In the sidebar, a regular tab shows × to close on hover; a pinned tab shows − to unload on hover while it is loaded, active or not.
- **Chrome extensions**: add them from the Chrome Web Store (with the install button on the store page) or load unpacked folders from Settings › Extensions. Onboarding offers uBlock Origin Lite, I still don't care about cookies, Dark Reader, Bitwarden and iCloud Passwords: each installs from the Chrome Web Store only when you click Add, and is turned on in every profile. Each extension is turned on in every profile by default, including profiles you create later, and can be turned off for one profile in Settings › Extensions. Store extensions don't update in the background: Settings › Extensions › Extension updates checks and applies newer versions from the Chrome Web Store, reloading the extension only in the profiles where it is on; folder extensions are updated by replacing their files.
- **Downloads**: asks before saving (or where to save, or never), configurable folder, unique names (`file (1).pdf`), live progress above the sidebar footer and in the Dock, pause/resume/cancel, show in Finder. ⌥⌘L or the sidebar button opens the Downloads window.
- **Import from Zen Browser**: Settings › Import reads a Zen profile (while Zen is open too) and adds its spaces, pin folders and tabs as new Pola spaces. Zen empty placeholders and non-web tabs are skipped; Zen containers, history and logins are not imported. Linux reads `~/.zen` or the Flatpak `~/.var/app/app.zen_browser.zen/zen`. If macOS blocks access to Zen's data, Open System Settings opens Files & Folders.
- **Import from Arc** (macOS and Windows): Settings › Import and the welcome setup read Arc's sidebar (`~/Library/Application Support/Arc/StorableSidebar.json`) for one Arc profile at a time and add its spaces with their pinned tabs and folders as new spaces, and its Favorites as Essentials, with favicons recovered in the background. Today tabs, history, passwords, sign-ins and extensions are not imported, and every tab opens in the default Pola profile. If macOS blocks access to Arc's data, Open System Settings opens Files & Folders.
- **Import from Chrome**: Settings › Import and the welcome setup read Google Chrome's bookmarks (`~/Library/Application Support/Google/Chrome` on macOS, `%LOCALAPPDATA%\Google\Chrome\User Data` on Windows, `~/.config/google-chrome` on Linux) for one Chrome profile at a time and add them as pinned tabs in a new space named `Chrome` (or `Chrome (<profile name>)` when Chrome has several profiles): the bookmarks bar sits at the root, Other Bookmarks and Mobile Bookmarks become collapsed folders, with the icons Chrome cached and the other favicons recovered in the background. Open tabs, history, passwords, cookies and extensions are not imported, and every tab opens in the default Pola profile. If macOS blocks access to Chrome's data, Open System Settings opens Files & Folders.
- **Import from Safari** (macOS): Settings › Import and the welcome setup read Safari bookmarks (Full Disk Access required) and add Favorites as pinned tabs, with the icons Safari cached and the other favicons recovered in the background, and bookmark folders as collapsed folders in a new space. Open tabs, Tab Groups, Reading List, history and passwords are not imported.
- **Editable shortcuts** with no restart: the file `~/Library/Application Support/Pola/keybindings.json` and the Settings › Shortcuts screen (record, disable, reset, conflict resolution).
- **Find in page** (⌘F, ⌘G / ⇧⌘G), zoom, page context menu, OAuth popups with `opener`, and permissions (notifications, camera/microphone, location, clipboard) remembered per profile and origin.
- **Default browser**: Settings › General shows the current default browser and lets the user switch to Pola (macOS and Windows through the system handlers, Linux through `xdg-settings` and `xdg-mime`); links and local `.html` files opened from other apps open as a new tab in the active space and profile. On macOS it works only in the packaged app installed in Applications. See `docs/architecture.md`.
- **Themes**: JSON theme files in `~/Library/Application Support/Pola/themes/` define colors, metrics and optional CSS, with separate light and dark theme slots, an appearance mode (match system, always light, always dark), twelve built-in themes, live reload, pasting a theme JSON from Settings › Appearance, a copyable theme guide (`design.md`), a Custom theme CSS switch (also in the View menu) and a Settings › Appearance screen. See `docs/themes.md`.
- **Interface languages**: the interface, menus, dialogs and native messages are available in English, Italian, French, German and Spanish. Pola follows the system language by default (English is the fallback) and lets you choose the language in Settings › General. Dates, times and numbers are formatted for the selected language, and the language is included in cloud sync.
- **Persistent state** written atomically with a backup (`state.json` + `state.bak.json`), with per-slice migrations.
- **License**: the first launch starts a 7-day free trial; Settings › License shows the countdown, then a notice after it ends. The key from the Dodo Payments purchase email activates the computer through the public Dodo license endpoints with no API key. The key is stored encrypted with `safeStorage` in `license.json` (on Linux without a keyring in `license.key` with `0600` permissions); Pola revalidates it at launch and every 24 hours and keeps working offline for up to 14 days from the last check. In the last 3 days of the trial a slim banner sits above the spaces row in the sidebar; after the trial ends (or when the license is revoked) a card with Buy a license and Enter key takes its place. Pola only shows these notices and never blocks browsing. See `docs/architecture.md`.

- **Cloud sync (Google Drive)**: Settings › Cloud sync connects a Google account (OAuth PKCE in the system browser) and keeps spaces, tabs, profiles, themes, side panel settings, search and download preferences, and custom shortcuts in sync through the file `Pola/pola-sync.json.gz` in the user's own Google Drive. The file is encrypted locally with a passphrase you choose (AES-256-GCM with a scrypt-derived key and a versioned salt/params envelope), so Google Drive cannot read its contents; enter the same passphrase on each device and Pola stores it locally with `safeStorage` (on Linux without a keyring it stays in memory for the session and Settings › Cloud sync shows a notice). A legacy unencrypted Drive copy is migrated only after an explicit confirmation. Cookies, sign-ins, extensions, downloads, permissions, suggestions, history and statistics stay on each device. The sync is a full snapshot replacement with a conflict prompt (Use This Computer / Use Remote / Cancel), no merge; a fresh install downloads an existing copy automatically. Cloud sync needs your own Google OAuth Desktop client: set `POLA_GOOGLE_CLIENT_ID` at runtime and `POLA_GOOGLE_CLIENT_SECRET` at runtime or at build time (inlined). Official builds ship the vendor's client; builds from source do not include one, and the section disables Sign in without it. See [docs/building.md](docs/building.md).

Known limits: one browser window only, no bookmarks or password manager, and no DRM playback on any platform. Downloads still running when Pola quits show as interrupted after a restart.

## Benchmarks

The repository includes a macOS benchmark suite comparing Pola, Ardia and Google Chrome, with a reproducible HTML report:

```bash
pnpm bench              # standard run
pnpm bench -- --quick   # quick smoke run
pnpm bench:report bench-results/<run>/results.json
```

See [bench/README.md](bench/README.md) for requirements, suites and fairness rules.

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

## Build and run

Requirements: macOS (Apple Silicon), Windows 10/11 (x64) or Linux (x64), Node.js ≥ 22.12, pnpm.

```bash
pnpm install
pnpm dev          # development
pnpm build        # build into out/
pnpm typecheck    # two tsconfigs: main/preload and renderer
pnpm lint         # ESLint with feature boundaries + license check
pnpm test         # unit tests (vitest)
pnpm e2e          # Playwright Electron tests, windows hidden (focus and PiP tests skipped)
pnpm e2e:headed   # Playwright Electron tests with visible windows
pnpm app install   # build the local arm64 DMG and install it into /Applications
pnpm app clean     # open an isolated app copy with a fresh profile
node scripts/dist.mjs --win    # Windows x64 installer into release/
node scripts/dist.mjs --linux  # Linux x64 .deb and .rpm into release/
```

`pnpm dev` runs as `Pola Dev` in its own space: `~/Library/Application Support/Pola Dev` (with its own `Pola Dev Safe Storage` keychain item), so it can run alongside an installed `/Applications/Pola.app` without touching its cookies, logins or data. On macOS, if `POLA_SIGN_IDENTITY`, `POLA_TEAM_ID`, `POLA_BUNDLE_ID`, `POLA_PROVISIONING_PROFILE` and `POLA_RELEASE_ENTITLEMENTS` are set and the identity is unlocked in the login keychain, `scripts/patch-dev-app.mjs` embeds `Contents/embedded.provisionprofile` and signs `Electron.app`, its helpers and `build/native/webauthn_native.node` with Hardened Runtime so iCloud Passwords and native passkeys work in dev. Without those variables (or with `POLA_DEV_SIGN=0`) it falls back to an unsigned `com.polabrowser.pola.dev` bundle without failing `postinstall` or `pnpm dev`. `POLA_USER_DATA` still overrides the directory for tests and `pnpm app clean`. See [docs/building.md](docs/building.md).

The local DMG built by `pnpm app install` is not notarized. `scripts/dist.mjs` signs it with the identity in `POLA_SIGN_IDENTITY` when that identity is in the Mac login keychain, which gives the app a stable signature for the keychain ACL of `Pola Safe Storage`; without the variable it falls back to the ad-hoc signature from `electron-builder.yml`. On first launch of an ad-hoc build, right-click › Open, or run `xattr -dr com.apple.quarantine /Applications/Pola.app`. Official notarized builds are distributed at [polabrowser.com](https://polabrowser.com). `pnpm release` builds and publishes them, see [Publishing a release](docs/building.md#publishing-a-release).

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

## Extensions

Verified on the Mac by installing them from the real Chrome Web Store and loading them:

- **Dark Reader** 4.9.x: installed from the Chrome Web Store, loaded and active.
- **uBlock Origin Lite** 2026.1214.1444: installed, service worker running, popup responsive and network requests blocked through declarativeNetRequest.
- **Bitwarden Password Manager** 2026.11.1: installed and loaded.
- **Vimium** 2.4.2: installed and loaded.
- A local unpacked extension (content script): loaded, ran on the page, and removed.

Known extension limits (they come from `electron-chrome-extensions`): not every Chrome API is implemented. `chrome.identity`, extension keyboard shortcuts (`chrome.commands` events are never emitted), `chrome.contextMenus.update` and `chrome.action.enable/disable` do not work or are not supported; `fontSettings` and `chrome.contextMenus` cause load warnings. Extensions that depend on these APIs may not work at all. Native messaging is patched in `patches/electron-chrome-extensions@4.10.0.patch` to keep the extension service worker alive while a native port is open, handle chunked/multi-message framing and UTF-8 payloads, and guard `stdin`/`stdout`/`stderr` stream errors (`EPIPE` / non-writable pipes) so an immediate host exit disconnects cleanly without crashing the main process, so hosts in Chrome's native messaging directories (including `com.apple.passwordmanager` for iCloud Passwords) work. Manifest V2 extensions that block requests through `chrome.webRequest` (such as classic uBlock Origin) cannot filter the network in Electron 45 / Chromium 156: use Manifest V3 extensions with `declarativeNetRequest`, such as uBlock Origin Lite. Extensions are installed once, in one shared folder (`Extensions/store`) for the store or the folder you picked, and loaded in every profile's session. Turning one off in a profile unloads it only there: its settings stay with that profile, while the files are shared. Remove deletes the extension from every profile. Profiles created later get every extension turned on. Store updates are not automatic, and pages open on `chrome-extension://` in a profile where an extension is turned off stop working until the tab is closed. `src/features/extensions/preload/compat.ts` aliases the `browser` global to the injected `chrome` APIs in extension pages and MV3 service workers, so extensions written against the WebExtension `browser` namespace (including uBlock Origin Lite) keep working. Bitwarden's FIDO2 page script wraps `navigator.credentials.get/create` in the page main world; Pola's native WebAuthn shim locks those methods as non-writable own properties, so passkey requests stay with Pola's native addon instead of Bitwarden.

## DRM

DRM playback is not supported in this release, and Pola does not sign its binaries with castLabs VMP. When a page requires Widevine or PlayReady, Pola replaces the page in the tab with an internal warning page (`pola-drm://warning/`) that explains the limit and keeps the original URL in the address field. The warning page names the URL and lists the other installed browsers, one row each, to open it there (Safari, Chrome, Edge, Firefox, Brave, Arc, Chromium, Opera or Vivaldi on macOS; Edge, Chrome, Firefox, Brave, Opera, Vivaldi or Chromium on Windows; matching PATH executables on Linux). Pola never opens itself and never calls the default browser handler, so nothing loops when Pola is the default browser, and nothing opens automatically without a click.

Detection has two paths: a main-world shim on `navigator.requestMediaKeySystemAccess` reports requests for Widevine (`com.widevine.*`) and PlayReady (`com.microsoft.playready*`) key systems only, and a curated fallback list of DRM streaming domains in `src/features/drm/main/domains.ts` catches navigations when a site bypasses the shim. Other key systems such as ClearKey and non-streaming sites do not trigger the warning. When the warning comes from either the domain fallback or a real key-system request, the page also offers **Continue without DRM** under **Or stay in Pola**, which opens the original URL in the tab anyway; an unchecked **Remember this choice for this site** checkbox controls whether the choice is saved for that site in the current profile, so later visits skip the warning only when it is checked (until private browsing closes for private profiles). The site may still work without protected media. To change the choice later, right-click the tab and open **Site settings…** to toggle **Continue without DRM** in the centered site settings dialog. **Go back** appears only when the tab has a previous page. The warning page replaces the DRM page in the tab history, so Back skips the page that triggered it. Builds from source and release builds share this behaviour; the Widevine component is not loaded and no VMP signing hooks are included.

## Google sign-in workaround

Google blocks sign-in from Electron on `accounts.google.com`. Pola makes each profile session look like Google Chrome consistently, across User-Agent, request headers, JavaScript APIs and the page-side `window.chrome`:

- **User-Agent**: reduced Chrome UA (`Chrome/<major>.0.0.0`) set on each profile session and as the app fallback.
- **Client Hints headers**: Electron sends no `Sec-CH-UA*` headers by default, so a hidden internal MV3 extension loaded in every profile session sets the low-entropy ones (`Sec-CH-UA`, `Sec-CH-UA-Mobile`, `Sec-CH-UA-Platform`) on secure/loopback origins through static `declarativeNetRequest` `modifyHeaders` rules. The brand list uses Chromium's GREASE algorithm and major-version shuffle (`Not:X-Brand`, `Chromium`, `Google Chrome`). The extension does not use `session.webRequest` because any listener on it makes Electron skip the extension network proxy and disables extension filtering (`declarativeNetRequest` and `chrome.webRequest`); high-entropy HTTP headers are not sent, while pages get those values from `navigator.userAgentData.getHighEntropyValues`.
- **`navigator.userAgentData`**: a session-level frame preload replaces it in the page's main world with the same brands, platform, mobile flag, `getHighEntropyValues` (including `formFactors: ['Desktop']`) and `toJSON`. It covers tabs, popups and iframes, including popups that do not use the tab preload.
- **`window.chrome`**: Electron exposes an empty `window.chrome`; the same preload adds `loadTimes`, `csi` and `app`.

The implementation lives in `src/features/profiles/main/identity.ts` (identity and header values), `src/features/profiles/main/identity-extension.ts` (hidden MV3 `declarativeNetRequest` extension with `modifyHeaders`), `src/features/profiles/main/index.ts` (per-session wiring) and `src/features/profiles/preload/identity.ts` (main-world patch). This is a workaround for Google's anti-abuse checks, not an official browser integration: it can break whenever Google changes detection or when Electron moves to a Chromium version whose client-hint details change, so it should be re-verified after Electron updates.

## Passkeys and Touch ID

- **Passkeys (iCloud Keychain)**: on signed builds with `com.apple.developer.web-browser.public-key-credential` on macOS 14 or later, Pola uses its native addon (`src/features/webauthn/native/webauthn_native.mm`, built by `pnpm build`, packaged in `Contents/Resources/native/webauthn_native.node`). A main-world shim for `navigator.credentials.get/create` forwards requests to the main process, which validates origin, top origin, relying party and the active tab, then drives `ASAuthorizationWebBrowserPlatformPublicKeyCredentialProvider` anchored to the browser window. This also works inside cross-origin iframes, including the App Store Connect login (`idmsa.apple.com` inside `appstoreconnect.apple.com`, rpId `apple.com`), where it reads the Apple device-trust blob through the `largeBlob.read` extension. Passkeys live in iCloud Keychain and are shared across Pola profiles and with Safari. Requests pass through to Chromium when they use non-https origins (except localhost and 127.0.0.1), related origins, cross-platform registration, security-key-only hints, or conditional mediation. For a `get` whose `allowCredentials` list only allows cross-platform transports, the main process asks the addon's `platformCredentialIds(rpId)` (`ASAuthorizationWebBrowserPublicKeyCredentialManager`, macOS 13.3+): a requested credential ID matching a platform passkey goes to the native addon, an `authorized` list with no match goes to Chromium, and any other state (including a 2 s timeout or unsupported) stays native; the one-time macOS authorization prompt is requested only from the active tab. The shim defines `get`/`create` as non-writable own properties of `navigator.credentials` in addition to the prototype patch, so a main-world wrapper injected by an extension (for example Bitwarden's FIDO2 page script) cannot shadow it. One request runs at a time in the active tab; `AbortSignal`, navigation and tab close cancel it. USB/NFC security keys remain with Chromium (a security key in a cross-origin iframe can still hit Chromium's Permissions Policy error), and conditional mediation is not supported in native mode.
- **Touch ID (native fallback)**: when the native mode is unavailable but a signed build carries a `keychain-access-groups` entry ending in `.webauthn` (in signed builds), Pola calls `app.configureWebAuthn({ touchID: { keychainAccessGroup } })` (Electron 45) and shows the sidebar account chooser for discoverable passkey sign-in (`select-webauthn-account`). Unsigned dev and ad-hoc builds have no WebAuthn entitlement and keep WebAuthn off (dev builds signed by `scripts/patch-dev-app.mjs` with the Developer ID provisioning profile and `build/native/webauthn_native.node` run in `native` mode just like release builds); startup logs one line with the active mode and reason, and `Pola --webauthn-self-check` prints the same report as JSON and exits.

## Design

Pola follows macOS conventions and the look of SwiftUI without using SwiftUI (which cannot run in Electron's Chromium renderer):

- **System colors** are read in the main process (`systemPreferences.getColor`, `getAccentColor`, `nativeTheme`) and published as CSS variables by the `appearance` feature. The selected theme overrides them through `themes` (colors, metrics, optional CSS); a theme without overrides keeps the system colors. They update when the theme or accent color changes. There are no hex colors outside `src/shared/renderer/ui/tokens.css` (checked by `pnpm lint`).
- **Native materials**: `sidebar` vibrancy for the main, settings and downloads windows, kept for the whole session; a theme with `vibrancy: false` paints an opaque background in CSS. Traffic lights, app and context menus, dialogs, native `<select>` elements, and real icons for downloaded files (`app.getFileIcon`).
- **Lucide icons** (ISC) with a 1.75 stroke, all mapped in `src/shared/renderer/ui/Icon.tsx`.
- **Components** in `src/shared/renderer/ui/` (IconButton, Button, TextField, Switch, PopUpButton, Chip, FormGroup/FormRow, ProgressBar/ProgressRing, Keycap), with typography, spacing, radius, height and animation tokens in `tokens.css`.
- The active sidebar item uses a neutral fill, the settings list highlights the selection in the accent color, the profile menu is native (`Menu.popup`), and tab and panel views sit flush against the sidebar, separated by 1px dividers.

## Architecture and shortcuts

- `docs/architecture.md`: feature-based structure, isolation rules enforced by ESLint, dependency graph, and the flow of commands, events and state.
- `docs/keybindings.md`: the `keybindings.json` format, key normalization, and the list of commands with their default keys.
- `docs/themes.md`: the theme file format, tokens, variants, vibrancy, CSS rules and examples.
- `docs/design.md`: the copy-ready theme guide written to the themes folder and shown in Settings, generated from the token registry.
