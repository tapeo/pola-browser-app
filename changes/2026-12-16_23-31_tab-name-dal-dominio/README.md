## Change

Le tab in sidebar, le tile essenziali e il menu del side panel mostrano il dominio dell'URL (senza `www`) invece del titolo della pagina.

## Decisions

- Nuovo helper `siteLabel(url)` in `src/shared/common/url.ts`: host con porta, `www.` iniziale rimosso, stringa vuota se l'URL non ha host.
- Fallback: `New tab` in sidebar e tile, `Untitled` nel menu del side panel.
- Il record `title` resta salvato per cronologia e altre funzioni; non viene più usato per l'etichetta visibile del tab.

## Files

- `src/shared/common/url.ts` (modified)
- `src/shared/common/url.test.ts` (modified)
- `src/features/spaces/renderer/TabRow.tsx` (modified)
- `src/features/spaces/renderer/EssentialsGrid.tsx` (modified)
- `src/features/spaces/main/panelTabs.ts` (modified)
