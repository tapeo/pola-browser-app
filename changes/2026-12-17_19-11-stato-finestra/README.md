## Change

La finestra principale riapre nell'ultima posizione, dimensione e stato (massimizzata o a schermo intero) invece di tornare sempre a 1320x860.

## Decisions

- Lo stato vive nella slice `window` dello store (`bounds`, `maximized`, `fullScreen`), schema in `src/shared/common/window-state.ts`.
- I bounds salvati usano sempre `getNormalBounds()`, così massimizzare o andare a schermo intero non sovrascrive le dimensioni normali da ripristinare.
- Lo stato viene riapplicato dopo `ready-to-show` (dopo `presentWindow`); nelle finestre background E2E non si massimizza né va a schermo intero.

## Files

- `src/shared/common/window-state.ts` (created)
- `src/shared/common/window-state.test.ts` (created)
- `src/features/shell/main/index.ts` (modified)
- `changes/2026-12-17_19-11-stato-finestra/README.md` (created)

## Verification

- Sul client: `pnpm typecheck`, `pnpm test`, `pnpm lint`, `pnpm build`.
