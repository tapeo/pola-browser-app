## Change

Native messaging reso affidabile per l'In-Page AutoFill di iCloud Passwords: il service worker MV3 resta vivo finché la porta nativa è aperta, il framing stdout/stdin gestisce chunk e UTF-8, e gli host vengono chiusi su unload/quit.

## Decisions

- Patch pnpm su `electron-chrome-extensions@4.10.0` in `patches/electron-chrome-extensions@4.10.0.patch` (CJS+ESM+preload), registrata in `pnpm-workspace.yaml`; non modificare `node_modules` a mano.
- `NativeMessagingHost` chiama `sender.startTask()` se disponibile (ServiceWorkerMain di Electron 45) e lo rilascia in `destroy()`; `RuntimeAPI` distrugge gli host su `extension-unloaded` e `before-quit`.
- `receive` accumula chunk e gestisce più messaggi per chunk; `send` usa `Buffer.from(...,'utf8')` per il prefisso di lunghezza.
- La disconnessione passa il motivo al preload e imposta `chrome.runtime.lastError` per il listener `onDisconnect` (mantenuto ~1.5 s per il retry differito di iCloud Passwords).
- Nota: resta il pairing PIN per avvio/profilo lato Apple; niente discovery di percorsi native messaging fuori da quelli di `electron-chrome-extensions`.

## Files

- `patches/electron-chrome-extensions@4.10.0.patch` (created)
- `pnpm-workspace.yaml` (modified)
- `pnpm-lock.yaml` (modified)
- `README.md` (modified)
- `src/app/renderer/settings/ExtensionsSection.tsx` (modified)
- `e2e/tests/features.spec.ts` (modified)

## Verification

- `pnpm typecheck`, `pnpm lint`, `pnpm test` verdi.
- Su macOS (client): `playwright test ... -g "native messaging framing"` verde (38 s; host mock, framing a chunk multipli, UTF-8, launch count 1 dopo 35 s e cleanup `exit`).
- E2E completa non eseguibile su Linux (manca `libgtk-3.so.0`).
