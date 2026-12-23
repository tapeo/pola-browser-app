## Change

Reduces the built-in themes from twelve to four carefully crafted themes with light and dark modes: System, Haze, Terminal Paper, High contrast and the redesigned Dusk (System stays the default). Paper and seven other themes move to the website gallery and saved selections migrate to the closest remaining theme.

## Decisions

- Built-in themes are `haze`, `terminal-paper`, `high-contrast` and `dusk`; every built-in supports both slots and `System` stays the default for new installations.
- `RETIRED_THEME_IDS` maps the old aliases (`slack` → haze, `snapshot` → system, `nier-automata` → terminal-paper, `classic-blue` → haze) directly to the remaining built-ins in one pass and keeps them reserved.
- The eight former built-in ids live in `REMOVED_BUILTIN_THEME_IDS` (`dossier`, `risograph`, `paper` → `terminal-paper`; `fjord`, `plum`, `blueprint` → `haze`; `graphite`, `gallery` → `system`). They are no longer reserved and convert at startup only when no user theme file has that id. `terminal-paper` and `dusk` are reserved as built-ins again.
- System fallback colors for Windows and Linux live in `src/shared/common/systemColors.ts` and feed both `appearance/main` and the token registry defaults; the contrast test now includes System at the `full` tier and measures sidebar gradients, the active row and the panel header.
- `ThemeSummary.preview` carries a resolved palette per slot; `ThemePreview` is the single mini-window card used by onboarding and Settings. Onboarding uses a 2x2 grid and localized descriptions instead of slot captions.
- Settings › Appearance adds **More themes**, which calls the new `themes.openGallery` command (`https://polabrowser.com/themes`).
- Haze uses the first gradient stop as `chrome-bg` so sidebar and panel header match, and sets dark `tab-unloaded-opacity` to `0.72`. Terminal Paper keeps its paper and ink palette, monospaced type, square corners, light and dark variants and stronger active-row `fill-1`. High contrast marks the active tab and Settings item with an accent border.
- `e2e/theme-captures.mjs` captures every theme and mode across the main window, New tab, Settings, Downloads and onboarding in `/tmp/pola-theme-captures`; it needs a built `out/` and `navigation.closeNewTab` called with `{}` (the command schema is an object).
- Generated theme docs and tokens are regenerated: `docs/design.md`, `docs/themes.md` tables and `src/shared/renderer/ui/tokens.generated.css`.

## Files

- `src/features/themes/main/builtin/*.ts` (modified: haze, terminal-paper, high-contrast; created: dusk; deleted: fjord, gallery, graphite, paper, plum, dossier, blueprint, risograph)
- `src/features/themes/main/tokens.ts`, `slots.ts`, `index.ts`, `commands.ts`, `builtins.ts`, `summaries.ts`, `preview.ts`, `token-registry.ts`, `token-docs.ts`, `guide.ts`, `guide-template.md` (modified/created)
- `src/features/themes/main/contrast.test.ts`, `builtins.test.ts`, `slots.test.ts`, `summaries.test.ts`, `resolve.test.ts`, `parse.test.ts`, `tokens.test.ts` (modified)
- `src/features/themes/renderer/ThemePicker.tsx`, `ThemeSlider.tsx`, `themeSelection.test.ts` (modified)
- `src/features/onboarding/renderer/ThemeStep.tsx`, `themeChoice.ts`, `themeChoice.test.ts`, `onboarding.css` (modified)
- `src/features/themes/main/builtin/dusk.ts`, `docs/design.md`, `docs/themes.md`, `release-notes/1.3.0.md` (created/modified)
- `src/shared/common/systemColors.ts`, `src/shared/renderer/ui/ThemePreview.tsx` (created)
- `src/shared/common/themeCatalog.ts`, `themeCatalog.test.ts` (deleted)
- `src/shared/common/types.ts`, `i18n/catalog-onboarding.ts`, `i18n/catalog-themes.ts`, `src/shared/renderer/ui/ui.css`, `tokens.generated.css`, `src/app/renderer/settings/settings.css`, `src/features/appearance/main/index.ts` (modified)
- `e2e/tests/themes.spec.ts`, `e2e/tests/onboarding.spec.ts`, `e2e/theme-captures.mjs` (modified/created)
- `docs/design.md`, `docs/themes.md`, `docs/features.md`, `release-notes/1.3.0.md` (modified/created)
- `changes/2026-12-23_01-11_temi-integrati-curati/captures/*` (created)

## Verification

- Client: `tsc` node + web, `eslint .`, `check-licenses.mjs`, `check-tokens.mjs`, `vitest run` on themes/onboarding (20 files, 159 tests), `electron-vite build`, Playwright `themes.spec.ts` + `onboarding.spec.ts` (12 passed), `node e2e/theme-captures.mjs` (System, Haze, Terminal Paper, High contrast and Dusk in light and dark captured).
- Not run clean: the full unit suite has one failing password bounds test from concurrent unrelated work (`src/features/passwords/shared/bounds.test.ts`); all theme and onboarding tests pass.
- Not run: visual check on real Windows and Linux; hero video regeneration on the website (ffmpeg not installed on the client); publishing the gallery or app.
