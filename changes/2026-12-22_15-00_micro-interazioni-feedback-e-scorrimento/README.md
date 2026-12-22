## Change

Le interazioni della sidebar e delle impostazioni danno un riscontro immediato: hover e stato premuto, comparsa di azioni di riga, menu estensioni e barra di ricerca con entrata morbida, modale delle impostazioni sito e liste di suggerimenti in dissolvenza. Le righe delle tab, le cartelle e le Essentials scorrono con FLIP quando ne chiudi, apri o sposti una; il cambio spazio entra con una breve dissolvenza e uno spostamento laterale nella direzione dello spazio.

## Decisions

- L'hover entra subito (`transition-duration: 0s`) e sfuma in uscita con `--duration-fast`; lo stato premuto delle righe e' un fondo `:active`, senza scale sulle righe.
- Il bounce al click resta a 0.99 (nessuno scale oltre l'1%) e si spegne quando il tema imposta `press-scale: 1` (Dossier, Terminal Paper). Le transizioni base stanno in `ui.css`, `sidebar.css`, `settings.css`; Haze ora include anche `color` nella sua regola per non sostituire per intero quelle dei pulsanti icona.
- `FolderBody` mantiene l'animazione altezza di 200 ms con la curva misurata su Arc `cubic-bezier(0, 0, 0.58, 1)`, indipendente dai token del tema; l'apertura/chiusura cartelle fa snapshot nel FLIP invece di animare le righe. I token `--duration-disclosure` restano invariati (default 150, Plum 500).
- L'apertura/chiusura cartelle ancora il contenuto in alto (`top: 0`), cosi' le righe si rivelano dall'header senza scorrere dentro il clip; durante l'animazione il bordo inferiore ha solo un mask fade di 10 px (`--space-5`) per non tagliare, rimosso a fine animazione. Il click sul folder header aggiorna subito lo stato locale (ottimistico) e avvia l'animazione senza aspettare l'IPC, riconciliato con `folder.collapsed` o annullato se il comando fallisce. Nessun opacity fade sulle righe.
- `useListMotion` misura gli offset di layout (non i transform) e parte dal residuo dell'animazione in corso, cosi' chiusure rapide di piu' tab non saltano. Chiavi di reset (cambio spazio, apertura/chiusura cartelle) fanno solo snapshot; l'apertura/chiusura cartelle continua a usare l'animazione di altezza del corpo. Le righe nuove compaiono in opacita', quelle rimosse spariscono subito e le altre scorrono. Tutto salta con `prefers-reduced-motion`.
- Il pannello New tab non anima l'altezza nel main (bordo e ombra resterebbero tagliati): l'altezza resta immediata e le righe compaiono in dissolvenza. La modale delle impostazioni sito usa opacita' e un piccolo spostamento verticale, senza scale.
- Le entrate gia' esistenti (`media-in`, `new-tab-in`, `welcome-step-in`) restano; menu estensioni e barra di ricerca usano `ui-rise-in`, le liste suggerimenti `ui-fade-in`.

## Files

- `src/shared/renderer/ui/`: `motion.ts`, `useListMotion.ts`, `motion.test.ts` (created), `clickBounce.ts`, `ui.css`, `tokens.generated.css` (modified)
- `src/app/renderer/sidebar/sidebar.css`, `src/app/renderer/settings/settings.css`, `src/app/renderer/downloads/downloads.css`, `src/app/renderer/newtab/newtab.css` (modified)
- `src/features/spaces/renderer/`: `SpaceTree.tsx`, `TabRow.tsx`, `FolderItem.tsx`, `EssentialsGrid.tsx` (modified)
- `src/features/suggestions/renderer/suggestions.css`, `src/features/history/renderer/history.css`, `src/features/drm/renderer/drm.css`, `src/features/drm/renderer/site-settings.css` (modified)
- `src/features/themes/main/`: `builtin/plum.ts` (modified; `builtin/haze.ts`, `token-registry.ts` e i token generati sono in `c4cad3a`)
- `docs/architecture.md`, `docs/themes.md` (modified; `docs/design.md` in `c4cad3a`)

## Verification

- Sul client macOS: `pnpm typecheck`, `pnpm lint`, `pnpm test` (158 file, 1024 test), `pnpm build`.
- E2E sul client: `smoke.spec` (1 passed), `tabs.spec` (14 passed), `essentials.spec` (3 passed), `features.spec -g folder` (6 passed).
