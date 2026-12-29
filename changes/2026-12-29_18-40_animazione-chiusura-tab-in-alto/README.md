## Change

Chiusura dei tab in alto animata come nella sidebar, in orizzontale.

## Decisions

- `useListMotion` supporta l'asse `x` anche per i tab: il fantasma di un tab rimosso (part `tab-row`) resta largo quanto il tab e viene ritagliato con `clipPath` da `inset(0 0 0 0)` a `inset(0 100% 0 0)`, mentre i tab successivi scorrono con il FLIP `translateX`; il ramo verticale resta invariato. Aggiunti `data-strip-tab` agli attributi rimossi dal clone del fantasma.
- `StripTab`, `PinnedIcon` e `FolderChip` hanno `data-flip-id`; `TabStrip` usa `useListMotion` su `innerRef` con `axis='x'`, selettore `[data-flip-id]:not([data-collapsed])`, `signature` che include struttura e tab attivo e `resetKey` sulle cartelle aperte/chiusa dello spazio, così il toggle cartelle non confligge con la transizione CSS di larghezza.
- Il nuovo tab entra con la dissolvenza/traslazione generica (niente animazione di larghezza che lasciasse `min-width: 0` addosso durante animazioni interrotte).

## Files

- `src/shared/renderer/ui/useListMotion.ts` (modified)
- `src/app/renderer/sidebar/TopBar.tsx`, `topbar.css` (modified)
- `src/features/spaces/renderer/TabStrip.tsx`, `StripTab.tsx`, `FolderChip.tsx` (modified)
- `e2e/tests/top-tabs-panel.spec.ts` (modified, attesa animazioni nel test larghezze)
- `docs/features.md`, `docs/architecture.md` (modified)

## Verification

- `pnpm typecheck`, `pnpm lint`, `pnpm build` e i 3 e2e di `top-tabs-panel.spec.ts` passano.
