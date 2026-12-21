# Change

Le estensioni installate dal Chrome Web Store hanno un aggiornamento manuale da Settings › Extensions e dal comando `extensions.checkForUpdates`: controllo delle versioni, download nella cartella store condivisa, aggiornamento del path nello stato e ricarica solo nei profili in cui l'estensione è attiva. Nessun auto-update in background.

# Decisions

- `autoUpdate` resta `false` in `installChromeWebStore`; l'unico innesco è il comando manuale `extensions.checkForUpdates` (schema `undefined`), chiamato dal pulsante Check for updates in Settings › Extensions.
- `updates.ts` separa controllo Omaha (`https://update.googleapis.com/service/update2/json`, risposta con prefisso `)]}'\n`), download e orchestrazione dietro `StoreUpdateEnvironment` (transport, downloader, profili e callback di load/unload), così i test usano risposte finte e cartelle temporanee. `storeUpdate.ts` collega l'ambiente reale a `downloadExtension` di `electron-chrome-web-store`, `profiles`, `runtime` e `runExclusive` (coda estratta in `queue.ts`).
- Gli item `source: 'folder'` sono esclusi dal controllo e restano aggiornati a mano. Le estensioni store con file mancanti finiscono in `failed` senza chiamare il controllo.
- Un aggiornamento viene applicato solo se il manifest scaricato in `<store>/<id>/<version>_0` ha versione strettamente maggiore di quella installata; download mancante o versione non nuova non cambia `item.path` e rimuove la cartella scaricata. La versione mostrata deriva dal manifest in `item.path`, quindi non serve un campo `version` nello schema né una migrazione.
- Dopo il download si aggiorna `item.path` nello slice e si ricarica l'estensione (unload con evento atteso, poi load) solo nei profili con `disabledIn` assente; i profili disattivati restano off, anche quando l'estensione è off in tutti i profili (i file vengono aggiornati comunque). La vecchia cartella versionata viene rimossa solo se interna a `Extensions/store`. I fallimenti di ricarica per singolo profilo non annullano l'aggiornamento: sono riportati in `failedProfiles`.
- Errori di rete/HTTP del controllo aggiornamenti fanno fallire il comando con un messaggio chiaro; gli errori per singola estensione finiscono in `failed` e non bloccano le altre. Il risultato (`ExtensionUpdateResult`) è un contratto in `shared/common/types.ts`; la UI mostra stato busy, esito ok/warning/errore con `role` e `aria-live` (testid `extensions-updates-status`) e disabilita il pulsante durante il controllo.
- `src/features/extensions/main/platform.ts` fornisce `extensionsPlatform` e i valori `os`/`arch` per la richiesta Omaha, nel rispetto dell'isolamento di piattaforma (niente `process.platform` fuori dal driver).

# Files

- `src/features/extensions/main/updates.ts` (created)
- `src/features/extensions/main/updates.test.ts` (created)
- `src/features/extensions/main/storeUpdate.ts` (created)
- `src/features/extensions/main/queue.ts` (created)
- `src/features/extensions/main/platform.ts` (created)
- `src/features/extensions/main/index.ts` (modified)
- `src/features/extensions/main/sync.ts` (modified)
- `src/shared/common/types.ts` (modified)
- `src/app/renderer/settings/ExtensionsSection.tsx` (modified)
- `docs/architecture.md` (modified)
- `README.md` (modified)
- `changes/2026-12-21_11-42_estensioni-aggiornamento-manuale/README.md` (created)

# Verification

Sul client Mac, in una copia temporanea del branch (checkout principale non toccato, poi rimossa): `npm run typecheck`, `npm run lint`, `npm test` (137 file, 879 test), `npm run build`, e `npm run e2e -- tests/features.spec.ts` con i casi `extensions: load unpacked folder and remove` e `extensions: on in every profile, off per profile, removed everywhere` passati.
