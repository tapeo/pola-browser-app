## Change

The window chrome is now a flat split view: sidebar, tab view and side panel sit flush and square, separated by 1px renderer-drawn dividers, instead of content and panel floating with an 8px margin and a 10px radius while the sidebar and address bar were straight.

## Decisions

- No `CONTENT_MARGIN` or `CONTENT_RADIUS`: views have no border radius and no inset. `CONTENT_DIVIDER = 1` in `src/shared/common/constants.ts`.
- Sidebar, tab and panel bounds are adjacent; the 1px dividers come from `.content-placeholder` borders in `sidebar.css` (right border only with `.has-panel`).
- Find bar is 40px tall at `top: 0` and matches `FIND_BAR_HEIGHT`; panel header is 36px at `top: 0`, transparent so vibrancy shows through, drag region with no-drag buttons.
- The panel can only be resized from the header row: below it the panel view covers renderer pixels. A full-height handle needs a transparent view or `before-mouse-event` (follow-up).
- HTML full screen is unchanged: views fill the window and the sidebar is hidden.

## Files

- `src/shared/common/constants.ts` (modified)
- `src/shared/main/layout.ts` (modified)
- `src/features/tabs/main/manager.ts` (modified)
- `src/features/side-panel/main/index.ts` (modified)
- `src/features/side-panel/renderer/PanelHeader.tsx` (modified)
- `src/features/find/renderer/FindBar.tsx` (modified)
- `src/app/renderer/sidebar/Sidebar.tsx` (modified)
- `src/app/renderer/sidebar/sidebar.css` (modified)
- `docs/architecture.md` (modified)
- `README.md` (modified)

## Verification

- On the client (synced copy): `npm run typecheck`, `npm run lint`, `npm test` (24 passed), `npm run build`, `npm run e2e` (17 passed).
- Not checked live: light/dark dividers contrast, window corner clipping the flush views, both resize handles, dragging from panel header.
