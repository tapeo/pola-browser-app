## Change

Hovering an inactive sidebar tab now shows × to close and remove it; the «−» unload button appears only on the active pinned tab.

## Decisions

- Action slot in `TabRow`: regular -> × `tabs.close`; pinned active -> «−» `tabs.unload`; pinned inactive -> × `tabs.close`. Essentials do not use `TabRow` (no button there).
- Folder rows (`small`) and side-panel-docked rows follow the same active/inactive rules. Audio button, crash icon and profile dot unchanged.
- `.tab-action`/`.tab-audio` become visible on `:hover`, `:focus-within` and `.active`; default remains `opacity: 0`.
- Closing a pinned tab removes it and pushes record+placement onto `closedStack`; ⇧⌘T reopens it as pinned.
- ⌘W and middle-click (`tabs.closeOrUnload`) stay as they were: pinned still unloads. Pinned context menu now offers both «Unload» and «Close»; regular keeps only «Close».

## Files

- `src/features/spaces/renderer/TabRow.tsx` (modified)
- `src/app/renderer/sidebar/sidebar.css` (modified)
- `src/features/spaces/main/index.ts` (modified)
- `e2e/tests/tabs.spec.ts` (modified)
- `README.md` (modified)

## Verification

- On the client (synced copy): `pnpm typecheck`, `pnpm lint`, `pnpm test` (40 passed), `pnpm build`.
- E2E: `tabs.spec.ts` 6 passed, 1 flaky first test failed at page-title wait and passed alone; new pinned-row test and existing unload test passed. Also one unrelated flaky `focus: address and find shortcuts...` in the full run.
