## Change

Downloads now ask before starting (with an optional Save As) and show a live download strip above the sidebar footer, with the destination folder in the strip and in every download row.

## Decisions

- `settings` slice is v2: `askDownloadLocation` is replaced by `downloadPrompt: 'confirm' | 'saveAs' | 'never'`; migration maps `true` to `saveAs` and `false` to `confirm`. Default is `confirm`.
- The confirmation sheet is synchronous (`showMessageSync` in `will-download`) because `setSavePath` only works inside that callback; buttons are `Download`, `Cancel`, `Save As…` (default Download, Esc Cancel). Save As uses the native save panel with the unique candidate path and keeps the chosen path even if the file exists.
- Active save paths are reserved so concurrent downloads never pick the same candidate name; reservation is released on `done`.
- `DownloadBar` sits between `MediaBar` and the sidebar footer, hidden while `sidebarMode === 'downloads'`; completed items hide after 8 s, interrupted items stay until dismissed, canceled items show nothing.
- `downloads.reveal` opens the destination folder when the file does not exist yet (active `.crdownload`).
- Quitting with active downloads shows a warning sheet (`Quit`/`Cancel`), skipped when `NIDO_E2E=1` so Playwright can close the app.
- E2E dialog stub lives in `src/shared/main/dialogs.ts`, exposed on `__nidoE2E.setDialogStub`/`getDialogCalls` only when `NIDO_E2E=1`. Any e2e test that triggers a download must set `downloadPrompt: 'never'` or install a stub, otherwise the native sheet blocks.

## Files

- `src/shared/common/format.ts` (created)
- `src/shared/common/settings.ts` (created)
- `src/shared/common/settings.test.ts` (created)
- `src/shared/common/types.ts` (modified)
- `src/shared/main/dialogs.ts` (modified)
- `src/app/main/index.ts` (modified)
- `src/features/shell/main/index.ts` (modified)
- `src/features/downloads/main/prompt.ts` (created)
- `src/features/downloads/main/index.ts` (modified)
- `src/features/downloads/renderer/DownloadsView.tsx` (modified)
- `src/features/downloads/renderer/index.ts` (modified)
- `src/app/renderer/sidebar/Sidebar.tsx` (modified)
- `src/app/renderer/sidebar/sidebar.css` (modified)
- `src/app/renderer/settings/Settings.tsx` (modified)
- `e2e/tests/profiles.spec.ts` (modified)
- `e2e/screenshots.mjs` (modified)
- `README.md` (modified)
- `docs/architecture.md` (modified)

## Verification

- `pnpm typecheck`, `pnpm lint`, `pnpm test`, `pnpm build` on the Mac.
- `e2e/tests/profiles.spec.ts` on the Mac.
