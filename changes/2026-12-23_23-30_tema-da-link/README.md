## Change

`pola://themes/<id>` links add a theme from the gallery at polabrowser.com: Pola opens Settings › Appearance with a confirmation panel (preview, name, author, **Use theme**), and only the confirmation writes a file and selects the theme. A link clicked inside Pola on the gallery works too, and **More themes** now opens the gallery in a Pola tab.

## Decisions

- **Only the id travels in the link.** The app downloads `https://polabrowser.com/themes/<id>/install.json` itself: no redirects, 10 s, 512 KiB, id must match. The file shape is a contract with `pola-web`.
- **Confirmation always.** Any page can open a `pola://` link, so nothing is saved or changed before **Use theme**. `themes.applyLink` uses the theme held in the main process, never JSON from a window.
- **File named after the gallery id**, so the same theme always lands in `<id>.json`; an identical saved theme (any file name) is selected, not duplicated; a different file with that name shows Replace / Keep both in the panel before any click.
- **Clicks inside Pola.** `openExternal` is answered `false` and, only for the main frame of `https://polabrowser.com`, runs `themes.openLink`. A theme link in a new tab or window is denied.
- **Windows.** `settings.closed` cancels a pending link; `onboarding.shown` brings Settings back in front of the welcome window. `shell.focusMainWindow` is new, so `themes` needs no import of another feature.
- **`pola` scheme** declared in `electron-builder.yml` and `resources/installer.nsh` (removed on uninstall, kept on update).

## Files

- `src/shared/common/theme-links.ts`, `src/features/themes/main/link-fetch.ts`, `link-request.ts`, `src/features/themes/renderer/ThemeLinkPanel.tsx`, `themeNotes.ts` (new, with tests for the first three)
- `src/features/themes/main/index.ts`, `commands.ts`, `import.ts`, `renderer/ThemesSection.tsx`, `ThemeImportPanel.tsx` (modified)
- `src/features/default-browser/main/index.ts`, `launch-urls.ts`, `permissions/main/index.ts`, `requests.ts`, `tabs/main/manager.ts`, `shell/main/index.ts`, `onboarding/main/index.ts` (modified)
- `src/shared/common/types.ts`, `i18n/catalog-themes.ts`, `app/renderer/settings/settings.css`, `electron-builder.yml`, `resources/installer.nsh` (modified)
- `docs/themes.md`, `architecture.md`, `features.md`, `release-notes/1.4.0.md`

## Verification

- Client: `tsc` node + web, `eslint .`, `check-licenses`, `check-tokens`, full `vitest run` (185 files, 1203 tests).
- Not run: Playwright, packaged builds (DMG, NSIS, deb/rpm), a real `pola://` link from a browser. `package.json` is still 1.3.1: bump and release are the owner's step.
