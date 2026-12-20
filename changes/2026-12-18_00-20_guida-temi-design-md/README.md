## Change

Aggiunge `design.md`, guida completa e autocontenuta per scrivere temi, generata dal token registry: viene scritta nella cartella dei temi accanto a `theme.schema.json`, copiata in `docs/design.md` e mostrata in Impostazioni › Aspetto con un pulsante per copiarla negli appunti.

## Decisions

- `guide-template.md` contiene prosa e segnaposto `<!-- pola:... -->`; `buildThemeGuide()` in `guide.ts` sostituisce i segnaposto con tabelle e liste generate in `token-docs.ts` da `token-registry.ts`, `tokens.ts`, `icons.ts`, schema e temi built-in. Output deterministico, solo `\n`, un solo newline finale, circa 50 KB.
- In `startThemes()` si scrivono `theme.schema.json` e `design.md` con `writeFileIfChanged(dir, fileName, text)` (era `writeSchemaIfChanged`); la scrittura della guida è in try/catch per non bloccare i temi. La scansione temi continua a leggere solo `*.json`, quindi `design.md` non entra nel limite di 100 file.
- `docs/design.md` è il copy versionato di `buildThemeGuide()`; `guide.test.ts` fallisce se diverge (con `POLA_WRITE_THEME_GUIDE=1` lo riscrive) e controlla anche copertura di token, chiavi schema, enum, icone, compact e built-in, più che ogni blocco ```json sia un tema valido senza warning.
- Comandi nuovi in main, `themes.guide` (restituisce il markdown) e `themes.copyGuide` (`clipboard.writeText` in main e `true`). La guida non entra in `ThemesViewState`; il renderer la chiede on-demand. Il preload non espone clipboard, quindi copiare in main evita dipendenze da `navigator.clipboard` nella finestra Impostazioni.
- UI in `ThemesSection`: pulsante toolbar **Theme guide** tra Paste JSON e Open themes folder, pannello inline `ThemeGuidePanel` (textarea read-only, **Copy design.md**, **Close**, avviso/errore), un solo pannello aperto alla volta tra guida e paste. Etichette e messaggi in inglese come il resto delle impostazioni.
- `docs/themes.md` e README aggiornati con la guida e il nuovo pulsante; i segnaposto della guida non usano i marker `<!-- color-tokens:start -->` di docs/themes.md, quindi il test di sync della documentazione resta invariato.

## Files

- `src/features/themes/main/guide-template.md` (created)
- `src/features/themes/main/guide.ts` (created)
- `src/features/themes/main/raw.d.ts` (created)
- `src/features/themes/main/guide.test.ts` (created)
- `src/features/themes/main/token-docs.ts` (modified)
- `src/features/themes/main/files.ts`, `files.test.ts` (modified)
- `src/features/themes/main/index.ts`, `commands.ts` (modified)
- `src/features/themes/renderer/ThemeGuidePanel.tsx` (created)
- `src/features/themes/renderer/ThemesSection.tsx` (modified)
- `src/app/renderer/settings/settings.css` (modified)
- `e2e/tests/themes.spec.ts` (modified)
- `docs/design.md` (created), `docs/themes.md`, `README.md` (modified)

## Verification

- `pnpm typecheck`, `pnpm test` (90 file, 574 test), `pnpm lint`, `pnpm build` sul client. `e2e/tests/themes.spec.ts` aggiornato (guida, clipboard con salvataggio/ripristino, pannello Impostazioni), da eseguire sul Mac con display.
