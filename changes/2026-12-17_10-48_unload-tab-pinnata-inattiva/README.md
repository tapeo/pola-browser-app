## Change

Hovering an inactive pinned tab row shows no action button, and the active pinned row shows «−» to unload instead of ×, so the row action can never close a pinned tab.

## Decisions

- Action slot in `TabRow`: regular -> × `tabs.close`; pinned/essential row active -> «−» `tabs.unload`; pinned/essential row inactive -> no action rendered. Reverses the inactive-pinned close rule from `2026-12-16_22-33_chiusura-tab-inattivi`; closing a pinned tab stays in the context menu and via `tabs.close`.
- The unload button lives in the DOM only for active pinned rows, so hover/focus cannot reveal it on inactive ones; middle-click (`tabs.closeOrUnload`) unchanged: pinned unloads, regular closes.

## Files

- `src/features/spaces/renderer/TabRow.tsx` (modified)
- `e2e/tests/tabs.spec.ts` (modified)
- `README.md` (modified)

## Verification

- Sul client (copia sincronizzata): `npm run typecheck`, `npm run lint`, `npm run build` puliti; `npm run e2e -- e2e/tests/tabs.spec.ts` (9 passed).
