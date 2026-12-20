## Change

Apertura e chiusura animate della tab sidebar (inclusi peek dal bordo e hold del chooser passkey) e del side panel (incluso un tab agganciato e l'header), senza animare drag di ridimensionamento, resize finestra, HTML fullscreen e cambio lato tema.

## Decisions

- Orologio unico nel main: `LayoutMotionController` in `src/shared/main/layoutMotion.ts`, due track (`sidebar`, `panel`) sotto un solo timer da 16 ms; apertura 200 ms, chiusura 160 ms, curva `ease-swift` (`cubic-bezier(0.2, 0.8, 0.2, 1)`), dedup a pixel interi, retarget dal valore live con floor 80 ms.
- `LayoutRegistry` ora espone `configureMotion`, `stopMotion`, `refresh({ animate?: boolean })` e i campi `targetSidebarWidth`, `sidebarProgress`, `sidebarAnimating`, `sidebarClosing`, `targetRightWidth`, `rightProgress`, `rightAnimating`, `rightClosing`; `setSidebarHold` usa `animate: true`. `refresh({ animate: true })` solo per sidebar visibility, hold e panel open/close; width drag, window resize, HTML fullscreen, cambio `sidebarPosition` e modalità istantanea fanno snap. `compute()` allinea i track non animati e mette `panelView.width` a `max(rightWidth, panelSpan)` quando il pannello è a filo del bordo destro, mentre con sidebar a destra visibile la clip alla `rightWidth` live.
- Frame: `app/main` ascolta `layout.onChange`, manda `layout-frame` (`LayoutFrameEvent`) su `pola:ui` solo alla finestra principale e chiede un broadcast quando i track da animati diventano fermi. Nessuna scrittura su store né `ui.notify` per frame; il renderer aggiorna variabili CSS (`--sidebar-live-width`, `--sidebar-live-inset`, `--sidebar-content-opacity`, `--panel-live-width`, `--panel-content-opacity`, `--tab-live-left`, `--tab-live-right`) via `useLayoutMotion` e cambia stato React solo per i booleani mounted/animating/closing.
- Sidebar drawer a piena larghezza con `translate3d` e `.sidebar-inner` in fade 0.25→1 (la `--sidebar-bg` resta opaca); header del pannello in `.panel-header-slot` clipped con la stessa opacità; FindBar e placeholder usano le variabili live. Resizer sidebar e `panelResizerBounds` nascosti durante l'animazione; `tabs.showInPanel` controlla `targetRightWidth > 0`; `applyLayout` del pannello non guarda più `panel.open` (la vista resta dipinta mentre scorre via fino a `panelView` nullo).
- `setOpen` del side panel chiama `refresh({ animate: true })` prima di `ensureView()`: `createView` chiama `applyResizerLayout` -> `layout.compute()` e, se l'animazione non è già partita, i track non animati verrebbero allineati di scatto alla larghezza 400.
- Semafori: su temi con sidebar a sinistra compaiono quando la larghezza live arriva a 80 (`SIDEBAR_TRAFFIC_LIGHTS_MIN_WIDTH`), sui temi con sidebar a destra restano legati a `targetShown`; `applySidebarTrafficLights` cachea l'ultimo valore.
- Riduci movimento: `configureMotion` in `startShell` passa a snap con `prefersReducedMotion` o `POLA_E2E=1` senza `POLA_E2E_MOTION=1`; gli E2E esistenti restano istantanei, il nuovo test usa `launchApp({ motion: true })`.
- `isInPeekZone` usa `max(sidebarWidth, targetSidebarWidth)` per non avviare la chiusura della peek durante l'apertura.
- Costanti in `src/shared/common/constants.ts`: `SIDEBAR_MOTION_OPEN_MS` 200, `SIDEBAR_MOTION_CLOSE_MS` 160, `SIDEBAR_MOTION_MIN_RETARGET_MS` 80, `SIDEBAR_MOTION_FRAME_MS` 16, `SIDEBAR_TRAFFIC_LIGHTS_MIN_WIDTH` 80.

## Files

- `src/shared/common/constants.ts` (modified)
- `src/shared/common/types.ts` (modified)
- `src/shared/main/layoutMotion.ts` (created)
- `src/shared/main/layoutMotion.test.ts` (created)
- `src/shared/main/layout.ts` (modified)
- `src/shared/main/layout.test.ts` (modified)
- `src/app/main/index.ts` (modified)
- `src/features/shell/main/index.ts` (modified)
- `src/features/shell/main/sidebar.ts` (modified)
- `src/features/shell/main/sidebarPeekBounds.ts` (modified)
- `src/features/shell/main/sidebarPeekBounds.test.ts` (modified)
- `src/features/side-panel/main/index.ts` (modified)
- `src/features/side-panel/main/resizerBounds.ts` (modified)
- `src/features/side-panel/main/resizerBounds.test.ts` (modified)
- `src/features/spaces/main/panelTabs.ts` (modified)
- `src/app/renderer/sidebar/useLayoutMotion.ts` (created)
- `src/app/renderer/sidebar/Sidebar.tsx` (modified)
- `src/app/renderer/sidebar/sidebar.css` (modified)
- `src/features/find/renderer/FindBar.tsx` (modified)
- `src/features/side-panel/renderer/PanelHeader.tsx` (modified)
- `docs/architecture.md` (modified)
- `e2e/harness/app.ts` (modified)
- `e2e/tests/features.spec.ts` (modified)

## Verification

- `pnpm typecheck`, `pnpm test` (85 file, 535 test), `pnpm lint` sul client: verdi.
- `pnpm exec electron-vite build` sul client: verde. `pnpm build` fallisce in `build:native` per il codice nativo webauthn in un'altra modifica in corso nel checkout (disponibilità macOS 14), non toccato qui.
- E2E sul client: `features.spec.ts` e `profiles.spec.ts` (29 test, incluso `sidebar motion`), più `-g "sidebar|side panel"` (10 test): tutti passati.
