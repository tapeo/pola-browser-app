## Change

Fase b1 dei CSS temi: `css` accettato come stringa o array di righe, interruttore Custom theme CSS (anche nel menu View), badge CSS e avviso in Paste JSON, ricette copiabili nel pannello Theme guide.

## Decisions

- `css` in input può essere stringa o array di stringhe unite con `\n` (vuoti e righe vuote ammessi); errori: `css must be a string or an array of strings`, `css[${i}] must be a string`; il limite 64 KiB vale sul testo unito e i warning del sanitizer contano la riga sul testo unito. Lo schema è `oneOf` stringa con `maxLength`/array di stringhe, radice ancora `additionalProperties: false`.
- `serializeTheme` scrive `css` come array di righe (`splitCssLines` in `css.ts`) solo se non è vuoto; il template starter resta senza chiave `css`. Paste JSON continua a scrivere l'oggetto così com'è, quindi conserva array o stringa.
- `ThemesViewState.customCss` e `ThemeSummary.hasCss`; `resolveTheme(theme, dark, { customCss })` di default `true`. Il toggle è `ThemesSlice.customCss?: boolean` (manca = on), **nessun bump di versione della slice** (è sincronizzata e versioni più nuove rompono il sync), schema zod con campo optional. `themes.setCustomCss`, `themes.toggleCustomCss` (handler in main), voce View `Toggle custom theme CSS` costruita a mano (non via `makeItem`, che disabiliterebbe comandi senza scorciatoia). Spento: si disattiva solo il `css` dei temi, il CSS delle `regions` resta; il badge ha classe `off`.
- Paste JSON: helper puro `pastedThemeHasCss` in `renderer/importCss.ts` mostra una nota prima di aggiungere; `ThemeImportAdded.hasCss` dal parser main decide il messaggio dopo l'aggiunta; CSS valido non genera warning (status/parser invariati).
- Ricette: `extractCssRecipes(markdown)` in `guide.ts` legge `### Recipes` da `guide-template.md`; main espone `themes.recipes` (cache lazy) e `themes.copyRecipe` con `format: 'css' | 'json'` (in main, `clipboard.writeText`; json = `JSON.stringify(splitCssLines(css), null, 2)`). Il pannello Theme guide ha select, anteprima e due pulsanti; la guida resta la fonte unica.
- Guide/docs aggiornati: top-level `css` stringa o array, sezione Turning theme CSS off, titoli ricette allineati, esempio CSS come array, istruzioni AI; `docs/design.md` rigenerato con `POLA_WRITE_THEME_GUIDE=1`. `docs/themes.md` e README documentano switch, comandi, slice e ricette.

## Files

- `src/features/themes/main/css.ts`, `parse.ts`, `builtins.ts`, `schema.ts`, `summaries.ts`, `resolve.ts`, `slots.ts`, `index.ts`, `commands.ts`, `import.ts`, `guide.ts` (modified)
- `src/features/themes/main/{css,parse,builtins,schema,resolve,import,guide}.test.ts`, `summaries.test.ts` (modified/created)
- `src/features/themes/renderer/{importCss.ts,ThemeImportPanel.tsx,ThemesSection.tsx,ThemeSlotList.tsx,ThemeModeRow.tsx,ThemeGuidePanel.tsx}`, `importCss.test.ts` (created/modified)
- `src/features/keybindings/main/index.ts`, `src/shared/common/types.ts`, `src/features/onboarding/renderer/themeChoice.test.ts` (modified)
- `src/app/renderer/settings/settings.css`, `src/features/themes/main/guide-template.md`, `docs/design.md`, `docs/themes.md`, `README.md` (modified)
- `e2e/tests/themes.spec.ts` (modified)

## Verification

- `pnpm typecheck`, `pnpm test` (93 file, 594 test), `pnpm lint`, `pnpm build` verdi. E2e aggiornato per badge, switch on/off con `--nier-grid`, paste con array css e ricette CSS/JSON; da eseguire sul Mac con display.
