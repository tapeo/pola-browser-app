# Browser predefinito

## Change

Aggiunta la sezione Settings › General con la riga Default browser: mostra il browser predefinito corrente, permette di impostare Nido con `app.setAsDefaultProtocolClient` su `http` e `https` e apre i link in arrivo da altre app come nuova tab. La feature `default-browser` gestisce stato dal sistema, comandi e coda degli URL; l'Info.plist dichiara gli schemi web e lo script di install aggiorna LaunchServices.

## Decisions

- **Niente persistenza**: lo stato è derivato dal sistema a ogni lettura, in quest'ordine: `unavailable` se `!app.isPackaged` (in dev si registrerebbe Electron.app), `default` se `isDefaultProtocolClient('http')` e `('https')`, `outside-applications` se `!app.isInApplicationsFolder()`, altrimenti `other` con il nome da `getApplicationInfoForProtocol('https://')` (null in caso di errore). Nessun campo in `Settings`, nessuna migrazione.
- **Azione**: `defaultBrowser.set` ricalcola lo stato, procede solo se `other`, chiama `setAsDefaultProtocolClient('http')` e `('https')` e restituisce true solo se entrambe riescono. Su macOS il ritorno indica solo che la richiesta è stata inoltrata: il renderer non si fida del valore, interroga lo stato al mount, subito dopo `set` e su `focus` della finestra Settings, e mostra "Choose Nido in the macOS dialog to finish." finché il dialogo non si chiude. Se l'utente sceglie Keep Safari la riga torna a `other` senza errore; `false` o eccezioni mostrano "macOS did not accept the change. Try again.".
- **UI**: nuova sezione `General`, prima voce del nav e sezione iniziale della finestra Settings. `DefaultBrowserRow` in `src/features/default-browser/renderer` usa `FormRow label="Default browser"` con i testi della tabella: checking, default con `Nido`, other con nome o "another browser", outside-applications, unavailable, errore. Il pulsante Make default è disabilitato fuori da `other` e durante la richiesta. Nessun pulsante verso Impostazioni di Sistema.
- **URL in arrivo**: `captureOpenUrls()` registra `app.on('open-url')` a livello di modulo in `app/main/index.ts` prima di `bootstrap()` (documentazione Electron: registrarlo prima di `ready`), chiama `preventDefault()` e accetta solo `http`/`https` tramite `toWebUrl`. `LaunchUrlQueue` tiene gli URL in memoria finché `startDefaultBrowser` (ultima feature in `buildFeatures`) non svuota la coda: così la sessione è ripristinata e `tabs.create` esiste. Le tab si aprono nello spazio e profilo attivi, in primo piano, poi la main window viene ripristinata/mostrata/messa a fuoco; se la main window manca l'URL viene scartato con log.
- **Feature e grafo**: `default-browser` dipende solo da `shell` (`getMainWindow`); le tab si aprono con `ctx.commands.execute('tabs.create', { url }, { source: 'system' })` senza importare `spaces`. Comandi `defaultBrowser.status` e `defaultBrowser.set` (`category: 'General'`, `scope: 'any'`, schema `z.undefined()`).
- **Packaging**: `electron-builder.yml` dichiara `protocols` top-level (`name: Web site URL`, `schemes: [http, https]`, `role: Viewer`) che genera `CFBundleURLTypes`; `scripts/install-app.mjs` esegue `lsregister -f /Applications/Nido.app` dopo `ditto`.
- **Limiti**: solo macOS, solo app pacchettizzata in Applications; file `.html` locali (`CFBundleDocumentTypes`/`open-file`), scelta del profilo per link e `second-instance` (macOS usa `open-url`) restano fuori. Due copie di `Nido.app` con lo stesso bundle id possono confondere LaunchServices nonostante `lsregister -f`. Da verificare sul Mac se il sistema mostra uno o due dialoghi con i due schemi e se Desktop & Dock elenca Nido con i soli `CFBundleURLTypes`.
- **Test**: `launch-urls.test.ts` copre `toWebUrl` (http/https, altri schemi, input non validi) e `LaunchUrlQueue` (coda prima di ready, ordine, apertura immediata dopo ready). `e2e/tests/features.spec.ts` verifica la sezione General iniziale con stato `unavailable`, apertura di una tab da `open-url` web e rifiuto di `mailto:`.

## Files

- `src/features/default-browser/shared/types.ts` (created)
- `src/features/default-browser/main/launch-urls.ts` (created)
- `src/features/default-browser/main/launch-urls.test.ts` (created)
- `src/features/default-browser/main/index.ts` (created)
- `src/features/default-browser/renderer/DefaultBrowserRow.tsx` (created)
- `src/features/default-browser/renderer/index.ts` (created)
- `src/app/main/index.ts` (modified)
- `src/app/main/features.ts` (modified)
- `src/app/renderer/settings/Settings.tsx` (modified)
- `eslint.config.mjs` (modified)
- `electron-builder.yml` (modified)
- `scripts/install-app.mjs` (modified)
- `e2e/tests/features.spec.ts` (modified)
- `docs/architecture.md` (modified)
- `README.md` (modified)

## Verification

Da eseguire sul Mac: `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm exec playwright test -c e2e/playwright.config.ts e2e/tests/features.spec.ts`, `pnpm build`. Prova manuale: Settings › General, Make default con Use Nido e Keep Safari, `open https://example.com` con Nido aperto e chiuso, link da Note o Mail, voce in Desktop & Dock; poi ripristinare il browser precedente.

Proposta di commit: `feat(default-browser): add default browser setting and open incoming web links`.
