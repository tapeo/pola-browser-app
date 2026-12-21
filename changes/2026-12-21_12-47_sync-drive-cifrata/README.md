## Change

Il file di sync in Google Drive (`Pola/pola-sync.json.gz`) è ora un envelope cifrato con AES-256-GCM e chiave derivata con scrypt dalla passphrase dell'utente, così il contenuto non è leggibile da chi accede al Drive.

## Decisions

- Contenitore esterno gzip di JSON `format: 'pola-sync'`, `formatVersion: 2`, `encryption: { version: 1, algorithm: 'aes-256-gcm', kdf: 'scrypt', kdfParams, salt, iv, tag }`, `ciphertext`; l'header (formato, versione, algoritmo, KDF, parametri, salt, iv) è AAD di GCM. Salt 16 byte e IV 12 byte nuovi a ogni upload; scrypt `N=32768, r=8, p=1, keyLength=32` con limiti validati in schema.
- Il payload interno resta l'envelope `format: 'pola-sync'`, `formatVersion: 1` con `contentHash`, `slices` e `files`, compresso prima della cifratura: hash, conflitti, validazione slice, migrazioni e staging/apply non cambiano.
- La passphrase non viene mai caricata; sta in `sync.json` `settings.passphrase` come blob `safeStorage` (fallback in memoria se `safeStorage` non è disponibile) e si condivide inserendo la stessa passphrase su ogni Mac. La chiave si ricalcola dal salt dell'envelope.
- Passphrase errata: `decodeEnvelope` restituisce `wrongPassphrase`, errore chiaro in UI, nessuna scrittura locale o su Drive. Passphrase mancante: sync e attivazione bloccati con `passphraseRequired`.
- File legacy `formatVersion: 1` non cifrato: resta leggibile, ma ogni scrittura/migrazione richiede conferma esplicita (`Encrypt the Drive copy?`), il dettaglio del conflitto e un banner in Settings › Cloud sync segnalano il file non cifrato; annullando il file su Drive resta intatto. Un download legacy viene cifrato al sync successivo dopo la stessa conferma.
- Comandi: `sync.setPassphrase` (minimo 8 caratteri + conferma), `sync.changePassphrase` (scarica e decifra la copia remota, la ricarica col nuovo segreto e salva la nuova passphrase solo dopo upload riuscito), `sync.forgetPassphrase`. `SyncView` espone `encryptionReady` e `legacyRemote`.
- Nuove stringhe in `SyncTexts` in inglese: il branch base non contiene il framework i18n (`feat/ui-localization`); al merge aggiungere le chiavi al catalogo `src/shared/common/i18n/catalog-services.ts` con it/fr/de/es.
- Hook e2e invariati; i test esistenti ora impostano la passphrase prima di attivare la sync.

## Files

- `src/features/sync/main/encryption.ts`, `encryption.test.ts`, `passphrase.ts`, `passphrase.test.ts` (created)
- `src/features/sync/main/engine.ts`, `index.ts`, `payload.ts`, `payload.test.ts`, `engine.test.ts`, `store.ts`, `store.test.ts`, `platform.test.ts` (modified)
- `src/features/sync/shared/schema.ts`, `schema.test.ts`, `texts.ts`, `types.ts` (modified)
- `src/features/sync/renderer/CloudSyncSection.tsx` (modified)
- `src/shared/common/types.ts` (modified)
- `e2e/tests/cloud-sync.spec.ts` (modified)
- `README.md`, `docs/architecture.md`, `docs/building.md` (modified)

## Verification

Sul client (copia temporanea del worktree in `/tmp/pola-sync-verify`, node_modules del checkout principale solo in lettura): typecheck node/web, lint, `vitest run` (141 file, 900 test), build Electron, e2e `cloud-sync.spec.ts` (3 test). Suite e2e completa: 71 passati, `updater.spec.ts` rosso preesistente (`waitFor`).
