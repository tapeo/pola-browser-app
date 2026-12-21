## Change

Integrato nel branch `release/1.0.5` (base `origin/main` `0f10d91`) le cinque funzionalità della 1.0.5 e `main` `c03a045` (updater con avviso e download), con localizzazione completa delle nuove stringhe.

## Decisions

- Branch integrati: `feat/ui-localization`, `feat/private-browsing`, `feat/manual-extension-updates`, `feat/drm-warning`, `feat/encrypted-cloud-sync`, poi `main` con `c03a045`.
- Nuove stringhe private, DRM, aggiornamento estensioni, sync cifrata e updater aggiunte ai cataloghi i18n en/it/fr/de/es; DRM in `catalog-drm.ts`; test di completezza verifica anche che i parametri `{...}` coincidano tra le lingue.
- Rimozione VMP mantenuta: nessuno script `vmp-sign*`, nessuna variabile EVS richiesta da `scripts/release.mjs` o documentata; `scripts/after-pack.mjs` applica solo fusi (con `EnableEmbeddedAsarIntegrityValidation` a `true`) e pulizia del provisioning profile dev.
- Updater: resta il solo avviso con Download/Later di `c03a045`, localizzato; nessun download/installazione in-app.
- Versione 1.0.4, sito `pola-web` e release notes non toccati.

## Files

- `src/shared/common/i18n/catalog-*.ts`, `messages.ts`, `i18n.test.ts` (modified/created)
- `src/app/renderer/sidebar/Sidebar.tsx`, `src/app/renderer/settings/ExtensionsSection.tsx` (modified)
- `src/features/drm/renderer/DrmWarningPage.tsx`, `src/features/extensions/main/updates.ts`, `src/features/navigation/renderer/UrlBar.tsx`, `src/features/spaces/main/index.ts`, `src/features/spaces/renderer/{SpacesFooter,TabRow}.tsx`, `src/shared/renderer/i18n.ts` (modified)
- `scripts/after-pack.mjs`, `scripts/after-pack.test.ts`, `scripts/release.mjs`, `docs/building.md` (modified in merge)
- `e2e/tests/features.spec.ts` (modified: attesa versione 7 dello schema settings)

## Verification

- `pnpm typecheck`, `pnpm lint`, `pnpm test` (149 file, 952 test), `pnpm build` passati.
- Sul client Mac: suite e2e completa 76/76 passata (con client OAuth di test in build), dopo l'aggiornamento di `e2e/tests/features.spec.ts` alla versione 7 dello schema settings.
