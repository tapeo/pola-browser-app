## Change

Link preview: a link that would open a new tab in the foreground, or Shift+click on any link, opens a real tab owned by the parent over the current page instead of a new tab.

## Decisions

- Rule is the same in every tab, pinned and essential included: `foreground-tab` and `new-window` window-open requests with an http(s) URL become previews; popup windows with dimensions stay windows; `background-tab` requests stay background tabs; links inside a preview open normal tabs. A same-tab link navigates normally, except that from pinned and essential tabs a plain click on an external link (different host, ignoring one leading `www.`) opens a preview; normal tabs never intercept clicks.
- New-tab and Shift+click decisions live in `TabManager.handleWindowOpen`, adopting the guest `webContents` Chromium created so referrer, `window.opener` and POST data are preserved. The preload never blocks a click waiting on main: it is told per tab whether it is a pinned/essential source (`pola:link-preview-tab-source`, initial query `pola:link-preview-tab-state`) and only for those intercepts a plain click on an external same-tab link, calling `preventDefault()` and sending `pola:link-preview-open-link` so main opens the preview (or falls back to `openUrl`). The preload also reports Esc (`pola:link-preview-escape`).
- Modifier keys are tracked per tab webContents from `before-input-event` (`heldModifiers`): Shift+click arrives as `new-window` (preview) while Shift+⌘+click arrives as `foreground-tab` with Meta held (opens a tab).
- The preview is a tab record with `previewOf: parentTabId`, no placement in `spaces`, excluded from persistence/sync in `tabs.state.projectTabsForPersistence`; `spaces` keeps the parent as `activeTabId` and `TabManager.getActiveTabId()`/`getActiveWebContents()` return the active preview.
- `linkPreview.openAsTab` (⌘O, `expand` icon) and `linkPreview.openInPanel` promote the same loaded view through `promotePreview` + `spaces.adoptTabRecord`; closing with remember pushes only non-private records to the closed-tab stack (⇧⌘T restores as a normal tab). `reopenPreviewView` handles a profile change from the preview's address chip; `closePreview` clears HTML full screen.
- Overlay (scrim + three buttons) is the transparent `linkpreview` `WebContentsView` over `layout.tab`, ordered by `TabManager.restack()` (base view, overlay, preview, other renderer overlays) with an early return when already stacked; the overlay clears and re-raises on visibility changes. The preview page uses `previewCardRect` with side and top/bottom margins, `setBorderRadius`, the `scrim` theme token and the `expand` icon.
- `watchPreviewWebContents` closes a preview whose URL never loaded when its webContents starts a download.
- No setting for pinned tabs: the settings slice stays at version 7, no extra settings field, no domain or host comparison. Names are the project's own: only link preview / `link-preview` (no external browser names in comments, tests or docs).

## Files

- `src/features/link-preview/{main,preload,shared}/*` (created; `domain.ts` removed)
- `src/app/renderer/linkpreview/*` (created)
- `src/features/tabs/main/{manager,state,state.test}.ts` (modified)
- `src/features/spaces/main/index.ts`, `src/features/spaces/renderer/{TabRow,EssentialsGrid}.tsx` (modified)
- `src/features/navigation/renderer/{UrlBar,NewTabPanel}.tsx`, `src/app/renderer/sidebar/sidebar.css` (modified)
- `src/app/main/features.ts`, `src/app/preload/tab.ts`, `electron.vite.config.ts`, `src/features/shell/main/index.ts` (modified)
- `src/shared/common/{types,settings,i18n/catalog-main}.ts`, `src/shared/common/icons.ts`, `src/app/renderer/settings/Settings.tsx` (modified)
- `src/features/themes/main/{token-registry,tokens}.ts`, `src/shared/renderer/ui/tokens.generated.css`, `docs/{themes,design,features,architecture,keybindings}.md` (modified)
- `e2e/tests/{link-preview,features}.spec.ts` (created/modified)
