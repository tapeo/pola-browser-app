## Change

With the side panel open, a button in its header shows any tab of the active space inside the side panel, and returns to the panel's own page.

## Decisions

- Docking is runtime only (`TabManager.dockedTabId`, exposed as `panelTabId` in `ViewState`); state.json and the `panel` slice are unchanged, so a restart shows the panel's own page.
- "Switch" means the panel temporarily takes the tab's existing `WebContentsView`: it keeps history, profile, loaded state and placement; the panel's own view stays alive but hidden. A real swap (Gemini becoming a tab) was rejected.
- Docking elects a new active tab first when the chosen tab was active (`electActiveTab` skips both the excluded and the docked tab; `activateTab` undocks the chosen tab, `cycle` skips it).
- Undocking happens on `tabs.returnFromPanel`, `sidePanel.home`, `sidePanel.close`/toggle, `tabs.unloaded`, closing/destroying the docked tab's view, or activating the docked tab.
- While docked, `sidePanel.back`/`reload` go to `tabs.back`/`tabs.reload` with the docked tab id; `sidePanel.home` runs `tabs.returnFromPanel` without reloading the panel page. `setOpen(false)` undocks first.
- `TabManager.applyBounds` repositions the docked view to `layout.panelView` on resize; HTML fullscreen requested by a docked tab is ignored.
- Button: in the side panel header (`PanelHeader.tsx`), after reload and before the spacer; `ui-icon-button ui-icon-button-sm panel-tab-switch` with `Icon name="swap"` (lucide `ArrowLeftRight`), `data-testid="panel-tab-switch"`, `aria-haspopup="menu"`; it inherits the header's `panel.open && !htmlFullScreen` visibility and its own disabled/label logic counts all tabs (essential, pinned, regular) of the active space. Labels: "Show a tab in the side panel", "Side panel is showing a tab" (+ `active` class), "No open tabs to show in the side panel". Moved from the address bar to the panel header at the user's request.
- Picker is a native Electron menu (`tabs.panelMenu`, like `navigation.profileMenu`): "Show current tab in side panel" first when there is an active tab, then every tab of the active space in `visibleOrder` grouped by kind via `panelTabCandidates` with checkbox items (docked tab checked), then separator and "Show side panel page"; no `sidePanel.open` command is needed because the button lives in the already-open panel header.
- `tabs.showInPanel` accepts any placement kind (essential, pinned, regular), not only regular tabs.
- Docked tab row gets `.in-panel` (opacity 0.55) and tooltip "Shown in side panel".
- Commands live in `src/features/spaces/main/panelTabs.ts` (owner feature of placements) and call `TabManager.dockTab`/`undockTab`.

## Files

- `src/shared/common/types.ts` (modified)
- `src/features/tabs/main/manager.ts` (modified)
- `src/features/tabs/main/index.ts` (modified)
- `src/features/spaces/main/state.ts` (modified)
- `src/features/spaces/main/state.test.ts` (modified)
- `src/features/spaces/main/panelTabs.ts` (created)
- `src/features/spaces/main/index.ts` (modified)
- `src/features/spaces/renderer/TabRow.tsx` (modified)
- `src/features/side-panel/main/index.ts` (modified)
- `src/features/side-panel/renderer/PanelHeader.tsx` (modified)
- `src/features/navigation/renderer/UrlBar.tsx` (modified)
- `src/shared/renderer/ui/Icon.tsx` (modified)
- `src/app/renderer/sidebar/sidebar.css` (modified)
- `e2e/tests/profiles.spec.ts` (modified)
- `docs/architecture.md` (modified)

## Verification

- On the client (synced copy): `pnpm typecheck`, `pnpm lint`, `pnpm test` (40 passed), `pnpm build`.
- `pnpm e2e` side-panel tests (2 passed); full run 22 passed, 1 failed (`focus: address and find shortcuts...`, timeout on initial tab focus while another e2e instance was running), then passed alone.
- Not checked live: native menu rendering and keyboard navigation (Playwright invokes `tabs.showInPanel` directly).
