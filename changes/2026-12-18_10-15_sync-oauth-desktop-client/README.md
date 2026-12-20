## Change

Ripristina il sign-in Google Drive con un client OAuth **Desktop app** e il flusso loopback `http://127.0.0.1:<porta>/callback`: Google blocca il loopback sul precedente client `Pola Browser Desktop` (`Error 400: invalid_request`, "The loopback flow has been blocked").

## Decisions

- `DEFAULT_GOOGLE_CLIENT_ID` in `src/features/sync/shared/config.ts` è il nuovo client Desktop app (`example-client-id-c0oe...apps.googleusercontent.com`); `POLA_GOOGLE_CLIENT_ID` resta come override.
- I client Desktop richiedono `client_secret` nel token endpoint (code exchange e refresh): `exchangeCode` e `refreshAccessToken` lo inviano solo quando definito.
- Il secret non è committato: `POLA_GOOGLE_CLIENT_SECRET` ha priorità a runtime; in build `electron.vite.config.ts` lo inlinia dalla variabile d'ambiente o dalla riga `POLA_GOOGLE_CLIENT_SECRET` di `~/.config/pola/private.env` (fallback vuoto se assente).
- `oauth-server.ts` e il flusso PKCE loopback restano invariati.

## Files

- `src/features/sync/shared/config.ts` (modified)
- `src/features/sync/main/google-auth.ts` (modified)
- `src/features/sync/main/google-auth.test.ts` (modified)
- `src/features/sync/main/engine.ts` (modified)
- `electron.vite.config.ts` (modified)
- `README.md`, `docs/architecture.md` (modified)

## Verification

- `pnpm typecheck`, `pnpm lint`, `pnpm test`, `pnpm build`; URL di autorizzazione del nuovo client verificato con `curl` (raggiunge `accounts.google.com/v3/signin/identifier`, nessun `invalid_request`).
