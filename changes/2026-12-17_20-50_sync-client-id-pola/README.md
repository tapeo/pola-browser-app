## Change

Per il primo rilascio interno la sincronizzazione Drive usa lo stesso client OAuth di Pola Browser, così il sign-in funziona senza creare un nuovo client Google.

## Decisions

- `DEFAULT_GOOGLE_CLIENT_ID` in `src/features/sync/shared/config.ts` è il client id Desktop di Pola Browser (`example-client-id-...apps.googleusercontent.com`); `NIDO_GOOGLE_CLIENT_ID` resta come override per sviluppo e per un client dedicato futuro.
- Il flusso resta il loopback `http://127.0.0.1:<porta>/callback` di Nido: funziona solo se il client di Pola è di tipo Desktop app (verificare in Google Cloud Console). La schermata di consenso mostra il branding di Pola.
- Con un client id presente `configured` è true: la sezione mostra "Sign in with Google" abilitato anche da disconnessi; il messaggio "not set up" compare solo se il client id viene svuotato.

## Files

- `src/features/sync/shared/config.ts` (modified)
- `README.md`, `docs/architecture.md` (modified)
- `e2e/tests/cloud-sync.spec.ts` (modified)
- `changes/2026-12-17_20-50_sync-client-id-pola/README.md` (created)

## Verification

- Sul client: `pnpm typecheck`, `pnpm lint`, `pnpm test`, `pnpm build`, `pnpm e2e`.
