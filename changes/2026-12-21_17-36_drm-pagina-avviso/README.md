## Change

La pagina di avviso DRM ha due gruppi di righe, "Apri lo stesso URL in un altro browser" e "Oppure resta in Pola", al posto dei bottoni sciolti.

## Decisions

- Ogni azione è una riga (`DrmActionRow`) dentro `FormGroup`; "Indietro" resta un bottone plain in fondo e compare solo se il tab ha una pagina precedente.
- Le icone dei browser arrivano dal comando `drm.browserIcons`, chiamato una volta dalla pagina. Non metterle in `ViewState`: sono data URL e verrebbero inviate a ogni aggiornamento.
- Su macOS le icone si leggono con `nativeImage.createThumbnailFromPath` sul percorso reale: `app.getFileIcon` dà un'icona generica e `/Applications/Safari.app` è un link simbolico. Su Windows si usa `getFileIcon`, su Linux il globo.
- `.drm-root` usa `100vh`: con `100%` lo sfondo si fermava a fine contenuto.

## Files

- `src/features/drm/renderer/DrmActionRow.tsx`, `src/features/drm/renderer/useBrowserIcons.ts` (created)
- `src/features/drm/renderer/DrmWarningPage.tsx`, `src/features/drm/renderer/drm.css` (modified)
- `src/features/drm/main/{index,actions,actions.test,platform,platform.darwin,platform.win32}.ts`, `src/features/drm/shared/contract.ts` (modified)
- `src/shared/common/i18n/catalog-drm.ts`, `e2e/tests/drm.spec.ts`, `README.md`, `docs/architecture.md` (modified)

## Verification

- Sul client macOS: typecheck, lint, test, build e `e2e/tests/drm.spec.ts` passati. Icone su Windows non provate.
