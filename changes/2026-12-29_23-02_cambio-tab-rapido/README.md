## Change

Switching to a tab that is not loaded yet is faster and no longer looks stuck on the previous page: hovering and pressing a tab start work before the click, and after 150 ms without the new page the old page is replaced by the theme background and the loading bar.

## Decisions

- Hovering an unloaded web tab for 60 ms sends `tabs.preconnect` (`TabManager.preconnectTab`, `session.preconnect` on the tab profile, one socket); primary pointer down outside `.tab-action`/`.strip-tab-action` sends `tabs.prepare` (`TabManager.prepareTab` calls `ensureView` without activating). Rows in another window, loaded, crashed and preview tabs are skipped; both commands take a required `tabId` so they stay out of the shortcut list.
- The switch reveal timer is 150 ms (`LOADING_BAR_DELAY_MS`) from `applyActiveTab`, cancelled on the next switch and `prepareClose`; `hideBackgroundTabViews` hides every visible tab view except the active, docked and preview ones only when the active page still has no committed page. Keep the delay at the loading bar delay and never hide views of a visible page: fast sites must not flash.
- The RAM-heavy startup preload of recent tabs and the tab preload size change were left out on purpose.
- Bench: `ready.html` accepts `delay` (ms, capped at 5000); `tabs` suite adds `unloadedSwitch` (unload via `tabs.unload`, activate, first paint) with 120 ms delay; so far only Pola implements the optional `unloadTab` adapter method, the report row stays empty for other browsers.

## Files

- `src/features/tabs/main/manager.ts`, `src/features/spaces/main/index.ts` (modified)
- `src/features/spaces/renderer/tabPrewarm.ts`, `tabPrewarm.test.ts` (created)
- `src/features/spaces/renderer/TabRow.tsx`, `StripTab.tsx`, `EssentialsGrid.tsx` (modified)
- `e2e/tests/tabs.spec.ts` (modified)
- `bench/pages/server.mjs`, `bench/browsers/pola.mjs`, `bench/suites/tabs.mjs`, `bench/report/metrics.mjs`, `bench/report.mjs`, `bench/README.md` (modified)
- `docs/features.md`, `docs/architecture.md` (modified)

## Verification

- On the Mac via `ssh client`, after `corami sync flush`: `pnpm typecheck`, `pnpm lint`, `pnpm test` (1388 passed), `pnpm build`.
- E2E on the Mac: `tabs.spec.ts`, `loading-bar.spec.ts`, `newtab.spec.ts` (27 passed).
- Not done: `pnpm bench` run (needs the unlocked Mac and installed browsers); bench scripts only syntax-checked.
