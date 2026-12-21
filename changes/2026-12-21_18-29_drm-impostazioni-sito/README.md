## Change

Aggiunta la voce **Impostazioni del sito…** nel menu contestuale di ogni tab web e un modal nella sidebar per cambiare la scelta **Continue without DRM** salvata per quel sito e profilo.

## Decisions

- Il menu contestuale dei tab aggiunge il gruppo `siteGroup` con il comando `drm.openSiteSettings`, attivo solo per URL http/https (`canOpenSiteSettings`).
- `drm.openSiteSettings` invia l'evento UI `site-settings-open` con tab, sito, stato salvato e flag profilo privato; `SiteSettingsModal` nella sidebar mostra il titolo `Settings for {site}` e uno switch `Continue without DRM`.
- Lo switch chiama `drm.setSiteRemembered`. Disattivarlo rimuove l'eccezione del sito (`removeSiteException`) e cancella le soppressioni per tab dello stesso profilo e sito, così la visita successiva mostra di nuovo l'avviso.
- Il modal è montato dentro l'`aside` della sidebar e copre solo la sidebar; `isWebUrl` è ora condiviso in `src/shared/common/url.ts` e riesportato dal contratto DRM.

## Files

- `src/features/drm/main/index.ts`, `src/features/drm/renderer/SiteSettingsModal.tsx`, `src/features/drm/renderer/site-settings.css`, `src/features/drm/renderer/index.ts` (modified/created)
- `src/features/drm/main/site-preference.ts`, `src/features/drm/main/site-preference.test.ts` (modified)
- `src/features/spaces/main/index.ts`, `src/features/spaces/main/tabContextMenu.ts`, `src/features/spaces/main/tabContextMenu.test.ts` (modified)
- `src/app/renderer/sidebar/Sidebar.tsx`, `src/shared/common/url.ts`, `src/shared/common/url.test.ts`, `src/features/drm/shared/contract.ts` (modified)
- `src/shared/common/i18n/catalog-drm.ts`, `src/shared/common/i18n/catalog-spaces.ts` (modified)
- `e2e/tests/drm.spec.ts`, `docs/architecture.md`, `README.md` (modified)

## Verification

- Sul client macOS: `pnpm typecheck`, `pnpm lint`, test mirati (11 file, 72 test), `pnpm build` e `pnpm e2e tests/drm.spec.ts` (3 test) passati.
