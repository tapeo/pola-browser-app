## Change

Impostazioni › Aspetto mostra tutti i temi in un solo slider senza anteprima: le due liste chiaro/scuro, divise in gruppi, ripetevano gli stessi temi. Scegliere un tema lo applica subito, senza un tasto "Usa tema".

## Decisions

- Cliccare una scheda o scorrere con le frecce applica il tema a tutti gli slot che supporta (`themes.select` senza slot); non resta un modo per assegnare temi diversi a chiaro e scuro dalla UI. Il comando accetta ancora `slot`.
- I temi con errori sono visibili con i loro messaggi, ma la selezione è disabilitata e le frecce li saltano.
- Ordine dello slider: Sistema, temi utente, integrati. `FEATURED_THEME_IDS` serve ormai solo all'onboarding.
- Niente più anteprima nell'iframe: il tema applicato si vede già in diretta in Impostazioni e nelle altre finestre. Rimossi `ThemePreviewFrame`, `ThemePreviewWindow`, `theme-preview.css`, `useThemePreview`, il comando `themes.preview`, il tipo `ThemePreview` e il token `theme-preview-height`.
- `sidebar.css` non viene più importato da `AppearanceSection.tsx`: la feature non dipende più da `@/app`.
- Gli avvisi di un tema compaiono nella sua scheda, non più in un elenco unico in alto.
- Non usare nomi di file che differiscono solo per maiuscole (`ThemePicker.tsx` / `themePicker.ts`): su macOS il typecheck fallisce.

## Files

- `src/features/themes/renderer/`: `ThemePicker.tsx`, `ThemeSlider.tsx`, `ThemeDetails.tsx`, `themeSelection.ts`, `themeSelection.test.ts`, `ThemesSection.tsx`, `ThemeGuidePanel.tsx` (created or modified), `ThemeSlotList.tsx` e i file dell'anteprima (deleted)
- `src/features/themes/main/`: `index.ts`, `commands.ts`, `resolve.ts`, `resolve.test.ts`, `token-registry.ts`, `guide-template.md` (modified)
- `src/app/renderer/settings/`: `AppearanceSection.tsx`, `Settings.tsx`, `settings.css` (created or modified)
- `src/shared/common/types.ts`, `src/shared/common/i18n/catalog-themes.ts`, `src/shared/renderer/ui/tokens.generated.css` (modified)
- `docs/design.md`, `docs/themes.md`, `docs/features.md`, `e2e/tests/themes.spec.ts` (modified)
