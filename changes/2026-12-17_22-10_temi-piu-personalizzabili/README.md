## Change

Lo schema JSON dei temi copre più dell'aspetto: geometria, icone, override per regione, materiale finestra, blur e sfumature, senza uscire dai token.

## Decisions

- Nuovi blocchi top-level: `regions` (per `data-region`, anche dentro `variants`), `icons` (whitelist Lucide in `src/shared/common/icons.ts`), `layout` (`sidebar-position`, `density`), `material` (materiale macOS mentre `vibrancy` è attivo).
- Colori: accettati anche gradienti CSS e `url(data:image/…)`; il resto è rifiutato come warning. Token colore nuovi `control-shadow` e `knob-shadow`.
- Chiavi e token sconosciuti restano warning, non errori: `theme.schema.json` resta chiuso (`additionalProperties: false`) per l'editor, il parser legge tollerante per i temi sincronizzati da versioni più nuove.
- `layout.density: "compact"` applica `COMPACT_METRICS` prima dei `metrics` del tema; i `metrics` vincenti. `layout.sidebar-position: "right"` specchia sidebar e pannello in `LayoutRegistry`, con adattamenti in Sidebar, PanelHeader, FindBar, PanelResizer e CSS.
- `panel-blur` (token metrico, default 0) pilota `backdrop-filter: blur(var(--panel-blur))` su menu, popover, pannelli e card New tab.
- Tutti i px fissi nei CSS delle feature sono diventati token metrici (Layout, Settings, New tab, Downloads, Welcome, Suggestions, Controls, Effects); test `no-raw-px.test.ts` rifiuta nuovi px a mano, `@media` esclusi.
- La pipeline resta a fonte unica: `token-registry.ts` genera CSS, schema e tabelle docs; `tokens.generated.css` e le tabelle in `docs/themes.md` vanno rigenerate quando si tocca il registry.
- `applyWindowMaterial` in `shell/main` è iniettato da `app/main` con `setThemeMaterialHandler`/`setWindowMaterialProvider`: `themes` non importa `shell`.

## Files

- `src/features/themes/main/token-registry.ts`, `tokens.ts`, `parse.ts`, `resolve.ts`, `schema.ts`, `builtins.ts`, `index.ts`, `token-docs.ts` (modified)
- `src/shared/common/icons.ts` (created), `src/shared/common/types.ts` (modified)
- `src/shared/renderer/ui/Icon.tsx`, `tokens.generated.css` (modified)
- `src/shared/main/layout.ts` (modified), `src/shared/main/layout.test.ts` (created)
- `src/features/shell/main/index.ts`, `src/app/main/index.ts` (modified)
- `src/features/themes/renderer/useThemeStyles.ts` (modified)
- `src/app/renderer/sidebar/Sidebar.tsx`, `sidebar.css` (modified)
- `src/features/side-panel/renderer/PanelHeader.tsx`, `src/features/find/renderer/FindBar.tsx`, `src/app/renderer/panelresizer/PanelResizer.tsx` (modified)
- CSS delle feature (modified): `ui.css`, `onboarding.css`, `settings.css`, `newtab.css`, `downloads.css`, `suggestions.css`, `history.css`, `panelresizer.css`
- `src/features/themes/main/resolve.test.ts`, `schema.test.ts`, `no-raw-px.test.ts` (created/modified)
- `docs/themes.md` (modified)

## Verification

- `pnpm typecheck`, `pnpm test` (82 file, 486 test), `pnpm lint` sul client: tutti verdi.
