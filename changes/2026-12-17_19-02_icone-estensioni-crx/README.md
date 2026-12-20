## Change

Le icone delle estensioni nella barra laterale tornano a caricarsi: il protocollo `crx://` viene registrato prima della creazione della finestra principale.

## Decisions

- `ElectronChromeExtensions.handleCRXProtocol(electronSession.defaultSession)` va chiamato in `initExtensionsRuntime` (fase di setup, dopo `app.whenReady()` e prima di `startShell`), non in `startExtensionRuntime`.
- In Electron 45 un handler `protocol.handle` registrato dopo la creazione del renderer non viene usato da quella finestra: le richieste `crx://` falliscono con `net::ERR_UNKNOWN_URL_SCHEME` e `ExtensionsMenu` ricade sulla lettera. Non spostare la chiamata nella fase di start.

## Files

- `src/features/extensions/main/runtime.ts` (modified)
- `changes/2026-12-17_19-02_icone-estensioni-crx/README.md` (created)

## Verification

- `node_modules/.bin/electron-vite build` sul client.
- Sonda Playwright Electron su un'estensione unpacked: l'immagine dell'icona nel menu ha `naturalWidth: 38`, nessun fallback a lettera.
