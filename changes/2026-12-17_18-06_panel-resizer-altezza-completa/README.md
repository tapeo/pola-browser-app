## Change

The side panel can now be resized along its whole left edge, not only from the 36px header, closing the follow-up noted in `changes/2026-12-16_17-42_split-view-senza-raggi/README.md`.

## Decisions

- The resizer is a transparent `WebContentsView` (`src/app/renderer/panelresizer`), created the first time the panel opens and placed above the tab and panel views.
- At rest it is a 6px strip full height at `panel.x - 1` (`PANEL_RESIZER_WIDTH`, `panelResizerBounds`); it does not move further left, so it never covers the tab scrollbar.
- During the drag it becomes a full-window shield (`panelResizerShieldBounds`); the delta uses pointer `screenX`, not `clientX`, because the view bounds change during the drag.
- `sidePanel.resizeStart` and `sidePanel.resizeEnd` toggle the shield, hide the resizer when the panel closes or enters HTML fullscreen, end the drag on window blur, and return focus to the previously focused webContents.
- `applyResizerLayout` raises the overlay with `addChildView` on layout changes and tab/view events (`tab.view-created` deferred because the tab view is added after the event, plus `tab.docked`, `tab.undocked`, `popup.tab-created`, `active-tab-changed`).
- The old DOM `.panel-resizer` in `PanelHeader` is gone; the header keeps a 5px `no-drag` edge under the strip so macOS does not start a window drag.
- Docked tabs need no special case: `layout.panel` exists, so the strip stays visible.

## Files

- `src/shared/common/constants.ts` (modified)
- `src/features/side-panel/main/resizerBounds.ts` (created)
- `src/features/side-panel/main/resizerBounds.test.ts` (created)
- `src/features/side-panel/main/resizer.ts` (created)
- `src/features/side-panel/main/index.ts` (modified)
- `src/features/side-panel/renderer/PanelHeader.tsx` (modified)
- `src/app/renderer/panelresizer/index.html` (created)
- `src/app/renderer/panelresizer/main.tsx` (created)
- `src/app/renderer/panelresizer/PanelResizer.tsx` (created)
- `src/app/renderer/panelresizer/panelresizer.css` (created)
- `src/app/renderer/sidebar/sidebar.css` (modified)
- `src/features/shell/main/index.ts` (modified)
- `electron.vite.config.ts` (modified)
- `e2e/tests/profiles.spec.ts` (modified)
- `docs/architecture.md` (modified)

## Verification

- On the client (synced copy): `npm run typecheck`, `npm run lint`, `npm test` (379 passed), `npm run build`, targeted `side panel` e2e specs (3 passed, including the full-height drag below the header).
- Full `npm run e2e`: 48 passed, 8 failures in unrelated specs (folder drag/order, identity platform, profile emoji settings, suggestions).
