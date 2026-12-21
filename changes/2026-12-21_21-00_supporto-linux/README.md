## Change

Supporto Linux x64 per Pola: pacchetti `.deb` e `.rpm`, finestra con barra del titolo nascosta e controlli nativi, integrazione con desktop (`com.polabrowser.pola.desktop`, browser predefinito), portachiavi con fallback per licenza e sync, import Chrome e Zen, profilo shortcut Linux, aggiornamenti con `minLinux` e documentazione aggiornata. Anche il sito pola-web serve il feed `linux-x64`, i pulsanti `.deb`/`.rpm`, requisiti, FAQ ed EULA aggiornati.

## Decisions

- Linux x64, `.deb` e `.rpm` senza AppImage: il profilo AppArmor installato da electron-builder su Ubuntu 24+ mantiene attivo il sandbox Chromium; niente VMP signing.
- `shell/main/platform.linux.ts`: `titleBarStyle: 'hidden'`, `titleBarOverlay` trasparente, sfondo opaco, 32px di chrome superiore; `hasTopTitleBar` vero per Linux. CSS usa `env(titlebar-area-x/width)` tramite token in `tokens.css`; il test no-raw-px ignora i fallback `env()`.
- Wayland: `supportsWindowPosition` e `supportsGlobalCursor` falsi; niente ripristino posizione né polling cursore, la sidebar peek chiude da eventi `pointerenter`/`pointerleave` del renderer inviati con `shell.setSidebarPeekPresence`.
- Portachiavi: `safeStorage.getSelectedStorageBackend() === 'basic_text'` conta come non sicuro per sync e licenza. Sync non salva token né passphrase e `SyncView.secureStorage` mostra l'avviso; la licenza usa `license.key` in userData con permessi `0600` solo su Linux, cancellato da `forgetKey`.
- Browser predefinito Linux: driver con `xdg-settings get/set default-web-browser` e `xdg-mime default` per `text/html`, `x-scheme-handler/http`, `x-scheme-handler/https`; `DefaultBrowserDriver` ha `isDefaultBrowser()`.
- Import: Chrome Linux in `~/.config/google-chrome`; Zen in `~/.zen` o Flatpak `~/.var/app/app.zen_browser.zen/zen`; Arc e Safari nascosti in impostazioni/onboarding su Linux via `supportsArcImport` e `supportsSafariImport`.
- Keybindings: `platform.linux.ts` riusa il profilo Windows; AltGr trattato come su Windows.
- Updater: `minLinux` (5.15) nel manifest; senza `minLinux` le copie Linux considerano la release aggiornata. `linux` e `linuxRpm` nel manifest pubblicato; testi di installazione Linux dedicati.
- Release: `afterPack` applica i fuse anche a Linux; `dist.mjs --linux`; `release-build.mjs buildLinux` scarica Electron Linux e crea `.deb`/`.rpm`; `release.mjs` li pubblica. Il `.rpm` richiede `rpmbuild` (`brew install rpm` sul Mac).
- Electron-builder: `desktopName` in `package.json`, `linux.syncDesktopName`, `executableName: pola`, `maintainer` e `homepage`; `mimeType: text/html` per `.html`/`.htm`. Dipendenze esplicite dopo i test reali: `deb.depends` aggiunge `libgbm1`, `libasound2t64 | libasound2`, `libxcomposite1`, `libxdamage1`, `libxfixes3`, `libxrandr2`, `libxkbcommon0`, `libpango-1.0-0`, `libcairo2`, `libdrm2` (il default electron-builder ometteva `libasound.so.2`); `rpm.depends` aggiunge `libsecret` e `alsa-lib` ai default. L'ordine `libasound2t64 | libasound2` evita che su Ubuntu 24 apt scelga il provider fittizio `liboss4-salsa-asound2`.
- Sito: `latest.ts` legge `linux`/`linuxRpm`; `InstallerCard` accetta più download; `/updates/v1/linux-x64/latest.json` servito; EULA e FAQ aggiornati.
- Non verificato: KDE Plasma, Ubuntu 22.04/Debian 12 e Fedora con GNOME desktop completo; i test UTM hanno usato Xvfb e Weston headless, non una sessione desktop reale.

## Files

- `package.json`, `electron-builder.yml`, `eslint.config.mjs`, `EULA.md`, `README.md` (modified)
- `docs/{architecture,building,keybindings}.md` (modified)
- `scripts/{after-pack.mjs,dist.mjs,release-build.mjs,release-manifest.mjs,release.mjs}` (modified)
- `scripts/{after-pack,dist,release-manifest}.test.ts`, `scripts/{dist,release-manifest}.d.mts` (modified)
- `src/shared/common/{platform.ts,platform.test.ts,types.ts}` (modified)
- `src/shared/common/i18n/{catalog-onboarding.ts,catalog-services.ts}` (modified)
- `src/shared/renderer/ui/tokens.css` (modified)
- `src/features/shell/main/{platform.ts,platform.darwin.ts,platform.win32.ts,platform.test.ts,index.ts,sidebarPeek.ts}` (modified)
- `src/features/shell/main/{platform.linux.ts,platform.linux.test.ts,platform.titlebar.ts}` (created)
- `src/app/renderer/sidebar/{Sidebar.tsx,sidebar.css}`, `src/app/renderer/downloads/downloads.css`, `src/app/renderer/settings/{ImportSection.tsx,settings.css}`, `src/features/onboarding/renderer/{ImportStep.tsx,onboarding.css}`, `src/features/onboarding/shared/{steps.ts,steps.test.ts}` (modified)
- `src/features/default-browser/main/{index.ts,platform.ts,platform.linux.ts,platform.darwin.ts,platform.win32.ts,platform.test.ts}`, `src/features/default-browser/renderer/useDefaultBrowser.ts` (modified; `platform.linux.ts` created)
- `src/features/license/main/vault.ts`, `src/features/license/main/vault.linux.test.ts` (modified/created)
- `src/features/sync/main/{engine.ts,tokens.ts,tokens.test.ts}`, `src/features/sync/renderer/CloudSyncSection.tsx`, `src/features/sync/shared/texts.ts` (modified)
- `src/features/chrome-import/main/{platform.ts,platform.linux.ts,platform.test.ts}` (modified/created)
- `src/features/zen-import/main/{platform.ts,platform.linux.ts,platform.test.ts}` (modified/created)
- `src/features/keybindings/shared/{platform.ts,platform.linux.ts,keys.ts,platform.test.ts}` (modified/created)
- `src/features/updater/shared/{manifest.ts,manifest.test.ts}`, `src/features/updater/main/engine.ts`, `src/features/updater/renderer/UpdatesCard.tsx` (modified)
- `src/features/themes/main/no-raw-px.test.ts` (modified)
- `../pola-web/app/lib/{latest.ts,site.ts}`, `../pola-web/app/download/{page.tsx,installer-card.tsx}`, `../pola-web/app/eula/page.tsx`, `../pola-web/app/layout.tsx`, `../pola-web/app/updates/v1/[platform]/latest.json/route.ts` (modified)

## Verification

- Sul client macOS: `pnpm typecheck`, `pnpm lint`, `pnpm test` (1011 test), `pnpm build`, `pnpm e2e` (80 test) passati; in `pola-web`: `pnpm lint`, `tsc --noEmit`, `pnpm build` passati.
- Sul client, con `brew install rpm` e `buildLinux` di `scripts/release-build.mjs`: creati `release/Pola-1.1.0-x64.deb` (101 MB) e `release/Pola-1.1.0-x64.rpm` (89 MB) con Electron Linux `v45.5.0+wvcus-linux-x64`; controllati con `ar`/`rpm -qip`/`rpm -qpR`/`rpm -qlp`: pacchetto `pola`, `/opt/Pola/pola`, `com.polabrowser.pola.desktop` con `StartupWMClass=com.polabrowser.pola`, MIME `text/html` e `x-scheme-handler/http(s)`, profilo AppArmor, dipendenza `libsecret` nel `.rpm`.
- UTM Ubuntu 24.04 x64 (immagine cloud, QEMU TCG, 4 GB): installato `Pola-1.1.0-x64.deb` con `apt`; creati `/opt/Pola/pola`, `/usr/bin/pola`, `/usr/share/applications/com.polabrowser.pola.desktop` e `/etc/apparmor.d/pola`; con `kernel.apparmor_restrict_unprivileged_userns=1` il profilo `pola (unconfined)` consente l'avvio con sandbox (renderer `--enable-sandbox`) sotto Xvfb, pagine sidebar/welcome/newtab via CDP, `data-platform=linux`, titlebar alto 32px con padding da `env(titlebar-area-*)`. Su Wayland (Weston headless) parte con `--ozone-platform=wayland`; peek sidebar: larghezza `-1` prima, `268` durante, `-1` dopo `shell.setSidebarPeekPresence {inside:false}`. `xdg-settings set/get default-web-browser` e `xdg-mime` per `text/html`, `x-scheme-handler/http`, `x-scheme-handler/https` funzionanti; rimozione pulita di `/opt/Pola`, `/usr/bin/pola`, desktop file e profilo AppArmor.
- UTM Fedora 45 x64 (immagine cloud, SELinux Enforcing): installato `Pola-1.1.0-x64.rpm` con `dnf` (dipendenze risolte, `ldd` senza librerie mancanti), avvio sotto Xvfb con sandbox e device target renderizzati; Settings › Cloud sync mostra l'avviso `sync-insecure-storage` senza portachiavi e `.settings-root` ha `padding-top: 32px`; `defaultBrowser.status` passa da `other` a `default` con `defaultBrowser.set`, e `xdg-settings`/`xdg-mime` tornano su `com.polabrowser.pola.desktop` per tutti e tre i tipi; rimozione con `dnf remove` (restano solo directory vuote in `/opt/Pola`).
- Da fare: prova manuale su un desktop GNOME/KDE completo e su Ubuntu 22.04/Debian 12.

feat(linux): add Linux platform support
