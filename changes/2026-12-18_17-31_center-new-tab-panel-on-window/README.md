## Change

Il pannello della new tab è centrato in orizzontale sulla finestra invece che sull'area contenuto, e può coprire il pannello laterale così resta al centro anche quando è aperto; non copre mai la sidebar.

## Decisions

- La centratura usa la larghezza della finestra (`layout.windowWidth`); lo spazio utile è la finestra meno la sidebar e il suo divider, calcolato da `newTabRegion(layout, sidebarPosition)` con la stessa regola di `tabDropBounds` (sidebar a sinistra, a destra o nascosta).
- Il clamp orizzontale è dentro questa regione, non dentro `layout.tab`: il pannello può sovrapporsi al pannello laterale destro, ma non alla sidebar, ombra inclusa. Il primo tentativo clampa va dentro `layout.tab` e con il pannello laterale aperto lasciava il pannello al centro dell'area centrale.
- L'ancoraggio verticale non cambia: `cardTop` resta `min(96, max(48, round(tab.height * 0.12)))` e l'altezza e `y` sono clampate dentro il rect dell'area contenuto, così il campo non salta quando il pannello cresce con i suggerimenti.
- Ordine delle viste: `applyNewTabLayout` viene richiamata anche in microtask dopo ogni `layout.onChange`, così il pannello new tab resta sopra le viste che il pannello laterale o il resizer riaggiungono durante lo stesso layout. Non togliere questo richiamo.

## Files

- `src/features/navigation/main/panelBounds.ts` (modified)
- `src/features/navigation/main/panelBounds.test.ts` (modified)
- `src/features/navigation/main/index.ts` (modified)
- `docs/architecture.md` (modified)
- `docs/design.md` (modified)
- `docs/themes.md` (modified)
- `src/features/themes/main/guide-template.md` (modified)
- `changes/2026-12-18_17-31_center-new-tab-panel-on-window/README.md` (created)

## Verification

- Sul Mac: `pnpm exec vitest run src/features/navigation/main/panelBounds.test.ts` (18 test), `pnpm eslint` sui file modificati, `pnpm typecheck` e `pnpm test` (100 file, 669 test) passano; `docs/design.md` rigenerato con `POLA_WRITE_THEME_GUIDE=1` e `guide.test.ts` passa.
- E2E sul Mac con pannello laterale aperto e new tab aperto: con finestra 1200px il pannello new tab resta centrato sulla finestra e sopra vista del pannello laterale e resizer; dopo `sidePanel.setWidth` e dopo resize a 1100px resta sopra le viste e clampato al bordo della sidebar. Test temporaneo rimosso dopo la verifica.
