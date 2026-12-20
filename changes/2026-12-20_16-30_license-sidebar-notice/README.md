## Change

L'avviso licenza nella sidebar non sta più a sinistra nella riga del footer: durante il trial è un banner sottile a tutta larghezza sopra la riga degli spazi, a trial scaduto diventa una card più evidente con le azioni per comprare o inserire la chiave.

## Decisions

- **Posizione**: `LicenseNotice` è reso dal ciclo dei blocchi in `Sidebar.tsx` subito prima di `sidebar-footer`, fuori dal suo div (che ha altezza fissa `--sidebar-footer-height`). Resta visibile anche se un tema nasconde `sidebar-footer`.
- **Banner** (`.license-banner`, `data-variant="banner"`): ultimi 3 giorni di trial (`Free trial ends in N days`) e needs-connection (`Verify your license`); clic apre Settings › License.
- **Card** (`.license-card`, `role="alert"`, `data-variant="card"`): trial scaduto (`Your free trial has ended`) e licenza revocata (`License no longer valid`), con bordo giallo, `Buy a license` (`license.openPurchase`) e `Enter key` (Settings › License). Non si chiude: resta finché lo stato non cambia. Nessun blocco della navigazione.
- `data-part="license-notice"` resta su entrambe le varianti per i temi.

## Files

- `src/features/license/renderer/LicenseNotice.tsx` (modified)
- `src/app/renderer/sidebar/Sidebar.tsx` (modified)
- `src/app/renderer/sidebar/sidebar.css` (modified)
- `docs/architecture.md`, `README.md` (modified)

## Verification

`pnpm typecheck`, `pnpm lint`, `pnpm test` (114 file, 744 test) puliti sul Mac. Aspetto da controllare a mano con Settings › Debug (3 days left, Trial expired).
