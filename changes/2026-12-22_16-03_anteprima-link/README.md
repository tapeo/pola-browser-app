## Change

Link preview (Little Arc / Zen Glance): links open in a tab owned by the parent, shown as a centered page over a dimmed backdrop instead of a new tab.

## Decisions

- Preview is a real tab record with `previewOf: parentTabId`, no placement in `spaces`, excluded from persistence/sync in `tabs.state.projectTabsForPersistence`; `spaces` keeps the parent as `activeTabId`.
- `TabManager.getActiveTabId()`/`getActiveWebContents()` return the active preview so reload, zoom, find, passkeys and extensions act on it.
- Opened by Shift+click from any tab, or by a plain click from pinned/essential tabs when `settings.linkPreviewAuto` (default on, Settings › General) and the target crosses the registrable domain (same-tab) or host (`target="_blank"`), plus the page context menu `Open link in preview`.
- Link interception happens in `features/link-preview/preload` on the window bubble click event with `ipcRenderer.sendSync('pola:link-click')`; do not move it to `will-navigate` or async IPC, the click decision must be synchronous before the page default action.
- `linkPreview.openAsTab` (⌘O) and `linkPreview.openInPanel` promote the same loaded view via `TabManager.promotePreview` + `spaces.adoptTabRecord`; closing the preview with remember pushes it to the closed-tab stack (⇧⌘T restores it as a normal tab).
- Overlay (backdrop + three buttons) is the transparent `linkpreview` renderer `WebContentsView` over `layout.tab`, ordered by `TabManager.restack()` below the preview page and above the tab views; the sidebar stays usable.
- Esc is reported by the tab preload (`pola:link-preview-escape`) only from the active preview webContents, ignoring editable targets and `defaultPrevented` pages; closing changes are not confirmed with a beforeunload dialog yet.
- Not done yet: opening/closing animation from the clicked link (`view.linkPreview.opening` stays false) and a beforeunload confirmation when the preview page has unsaved changes; per-frame resize is deliberately avoided.

## Files

- `src/features/link-preview/main/index.ts` (created)
- `src/features/link-preview/preload/index.ts` (created)
- `src/features/link-preview/shared/{bounds,domain,channels}.ts` (created) + tests
- `src/app/renderer/linkpreview/*` (created)
- `src/features/tabs/main/manager.ts`, `state.ts`, `state.test.ts` (modified)
- `src/features/spaces/main/index.ts`, `renderer/TabRow.tsx` (modified)
- `src/features/navigation/renderer/{UrlBar,NewTabPanel}.tsx` (modified)
- `src/features/shell/main/index.ts`, `src/app/main/features.ts`, `src/app/preload/tab.ts`, `electron.vite.config.ts`, `src/shared/common/{types,settings,i18n/catalog-main}.ts`, `src/app/renderer/settings/Settings.tsx`, `src/app/renderer/sidebar/sidebar.css` (modified)
- `src/features/themes/main/tokens.ts`, `docs/{design,features,architecture,keybindings}.md` (modified)
- `e2e/tests/link-preview.spec.ts` (created), `e2e/tests/features.spec.ts` (modified: settings slice version 8)
