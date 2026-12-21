## Change

La pagina di avviso DRM ha una checkbox non preselezionata per ricordare la scelta per il sito, e il modal Impostazioni del sito è ora centrale sull'intera finestra invece che dentro la sidebar.

## Decisions

- `drm.continue` accetta `remember?: boolean`; salva l'eccezione del sito solo quando è `true`, altrimenti resta la sola soppressione per tab e URL. La checkbox `.drm-remember` in `DrmWarningPage` parte sempre deselezionata.
- `drm.openSiteSettings` imposta `ViewState.siteSettings` e apre un `WebContentsView` dedicato (`main/site-settings-overlay.ts`) a tutto content bounds sopra la finestra, con preload bare e registrato in `registerRendererContents`; la vista resta caricata tra le aperture, viene ridimensionata sul resize e riceve lo stato via `pola:view`.
- La nuova entry renderer è `app/renderer/sitesettings` (`SiteSettingsPage` + `SiteSettingsModal` con scrim full-window e card centrata `max-width: var(--welcome-body-width)`). `drm.closeSiteSettings` azzera `siteSettings`, stacca la vista e restituisce il focus alla finestra principale.
- Rimosso il modal dalla sidebar. `drm` può ora importare `shell` nel grafo ESLint e nella documentazione.

## Files

- `src/features/drm/renderer/DrmWarningPage.tsx`, `src/features/drm/renderer/drm.css`, `src/features/drm/renderer/SiteSettingsModal.tsx`, `src/features/drm/renderer/site-settings.css` (modified)
- `src/features/drm/main/index.ts`, `src/features/drm/main/site-settings-overlay.ts` (modified/created)
- `src/app/renderer/sitesettings/{index.html,main.tsx,SiteSettingsPage.tsx}` (created)
- `src/app/renderer/sidebar/Sidebar.tsx`, `src/features/shell/main/index.ts`, `electron.vite.config.ts` (modified)
- `src/shared/common/types.ts`, `src/shared/common/i18n/catalog-drm.ts`, `eslint.config.mjs` (modified)
- `e2e/tests/drm.spec.ts`, `docs/architecture.md`, `README.md` (modified)

## Verification

- Sul client macOS: `pnpm typecheck`, `pnpm lint`, test mirati (11 file, 72 test), `pnpm build` e `pnpm e2e tests/drm.spec.ts` (3 test) passati.
