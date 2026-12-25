## Change

A Copy address command and button on the address field, confirmed with a check mark.

## Decisions

- `navigation.copyUrl` defaults to ⇧⌘C (Ctrl+Shift+C on Windows and Linux) and takes precedence over pages that use it
- it copies the record URL of the preview if one is open, otherwise of the active tab; tracking parameters are kept
- the button shows only on hover or focus of the address field; with the sidebar hidden the shortcut gives no visual confirmation
- `ui-visually-hidden` in `ui.css` is the class for screen reader only text

## Files

- `src/features/navigation/main/copyUrl.ts` (created)
- `src/features/navigation/main/index.ts` (modified)
- `src/features/navigation/renderer/CopyAddressButton.tsx` (created)
- `src/features/navigation/renderer/UrlBar.tsx` (modified)
- `src/features/keybindings/main/index.ts` (modified)
- `src/shared/common/i18n/catalog-common.ts` (modified)
- `src/shared/renderer/ui/ui.css`, `src/app/renderer/sidebar/sidebar.css` (modified)
- `docs/features.md`, `docs/keybindings.md` (modified)
