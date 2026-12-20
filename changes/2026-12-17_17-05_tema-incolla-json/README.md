## Change

Settings › Appearance can now take a theme pasted as JSON, so adding or updating a theme no longer needs opening the themes folder.

## Decisions

- **Paste JSON** in the Appearance toolbar opens an inline panel: monospace text area, **Add theme** and **Cancel**, Cmd/Ctrl+Enter submits. The panel closes on success and shows `Added "<name>" and selected it.` plus the warning count if any.
- Validation happens in the main process before writing: empty text, over 256 KiB, invalid JSON (parser message shown), non-object root, version other than 1, blocking theme errors. A missing `version` is filled with `1`. Warnings save and appear in the existing issues list.
- The file id is `slugifyThemeName(name)`: NFKD without accents, lowercase, non-alphanumeric runs to `-`, trimmed and cut to 40 characters, fallback `my-theme`.
- Reserved ids get a suffix without asking (`Paper` becomes `paper-2.json`). An existing user theme returns `conflict`; the panel offers **Replace** (same file and id), **Keep both** (`-2`, `-3`, ...) or **Cancel**. Editing the text clears the conflict.
- The 100-file folder limit refuses new files with `The themes folder already has 100 themes`; replace still works.
- The pasted object is written as parsed, not through `serializeTheme`: unknown keys and raw values stay in the file. Only a missing `version` is injected first.
- `themes.import({ text, onConflict: 'ask' | 'replace' | 'keepBoth' })` returns `ThemeImportResult` (`invalid`, `conflict`, `added` with `replaced` and `warnings`); validation and conflict outcomes are data, I/O failures throw. Logic lives in `themes/main/import.ts`, command registrations moved to `themes/main/commands.ts`.
- A new theme calls `selectTheme` (both supported slots); replacing a theme already in a slot keeps the slots as they are, otherwise it is selected too. The editor is not opened.
- `prepareThemeImport` valida il contenuto con `parseThemeObject(..., 'builtin')`: salta solo il controllo degli id riservati, che `writeImportedTheme` risolve rinominando la base.
- Il messaggio di aggiunta usa il nome del tema; i warning restano visibili nell'elenco problemi esistente della sezione, sopra il messaggio.

## Files

- `src/shared/common/types.ts` (modified)
- `src/shared/renderer/ui/components.tsx` (modified)
- `src/features/themes/main/files.ts` (modified)
- `src/features/themes/main/files.test.ts` (modified)
- `src/features/themes/main/import.ts` (created)
- `src/features/themes/main/import.test.ts` (created)
- `src/features/themes/main/commands.ts` (created)
- `src/features/themes/main/index.ts` (modified)
- `src/features/themes/renderer/ThemeImportPanel.tsx` (created)
- `src/features/themes/renderer/ThemesSection.tsx` (modified)
- `src/app/renderer/settings/settings.css` (modified)
- `e2e/tests/themes.spec.ts` (modified)
- `docs/themes.md` (modified)
- `README.md` (modified)
- `changes/2026-12-17_17-05_tema-incolla-json/README.md` (created)

## Verification

- `tsc` node e web, `eslint .`, `check-licenses.mjs`, `check-tokens.mjs` puliti (sul client).
- `vitest run`: 53 file, 328 test passati (incluso `import.test.ts`).
- `electron-vite build` e `playwright test e2e/tests/themes.spec.ts` sul client: 2 test passati.
