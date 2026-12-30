## Change

Choosing a theme never changes the appearance mode: Settings › Appearance separates the Light and Dark slots with two tabs, each listing only the themes that support that slot, and a single-mode theme no longer forces `nativeTheme.themeSource` or the web pages' `prefers-color-scheme`.

## Decisions

- `themes.select` without `slot` assigns the theme to every slot in `supports` and leaves `mode` alone; with `slot` it changes only that slot. No code path mutates `mode` on selection, import, gallery link, duplicate or onboarding.
- `restoreMode` stays in the persisted schema only for reading old state: `startThemes` restores it once through `modeFromStoredSlice` and clears it on the next persist. Slice version stays `2`.
- `ThemesViewState.modeForced` is gone; `ThemeImportAdded.supports` is the contract for "added for the other mode" notices.
- `supportedSlots` lives in `resolve.ts`; `supportsOf` was removed from `summaries.ts`.
- The picker keeps a local `editingSlot` that follows `themesView.slot` when the active slot changes. Card radio inputs are `theme-light` / `theme-dark`; the radiogroup is `Light theme` / `Dark theme`.
- New theme strings in `catalog-themes.ts` must keep the same placeholders in all 5 locales.

## Files

- `src/features/themes/main/slots.ts` (modified)
- `src/features/themes/main/index.ts` (modified)
- `src/features/themes/main/resolve.ts` (modified)
- `src/features/themes/main/summaries.ts` (modified)
- `src/features/themes/main/import.ts` (modified)
- `src/features/themes/main/link-request.ts` (modified)
- `src/features/themes/main/slots.test.ts` (modified)
- `src/features/themes/main/guide-template.md` (modified)
- `src/features/themes/renderer/themeSelection.ts` (modified)
- `src/features/themes/renderer/themeSelection.test.ts` (modified)
- `src/features/themes/renderer/ThemePicker.tsx` (modified)
- `src/features/themes/renderer/ThemeSlider.tsx` (modified)
- `src/features/themes/renderer/ThemeDetails.tsx` (modified)
- `src/features/themes/renderer/ThemeImportPanel.tsx` (modified)
- `src/features/themes/renderer/ThemeLinkPanel.tsx` (modified)
- `src/features/themes/renderer/ThemesSection.tsx` (modified)
- `src/features/onboarding/renderer/ThemeStep.tsx` (modified)
- `src/features/onboarding/renderer/themeChoice.ts` (modified)
- `src/features/onboarding/renderer/themeChoice.test.ts` (modified)
- `src/shared/common/types.ts` (modified)
- `src/shared/common/i18n/catalog-themes.ts` (modified)
- `src/app/renderer/settings/settings.css` (modified)
- `e2e/tests/themes.spec.ts` (modified)
- `docs/themes.md` (modified)
- `docs/design.md` (modified, regenerated)
- `docs/architecture.md` (modified)

## Verification

On the client: `vitest run` (1384 passed), both `tsc --noEmit` projects, `eslint .`, Playwright `themes.spec.ts` and `onboarding.spec.ts` all pass.
