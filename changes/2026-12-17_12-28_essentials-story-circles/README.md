## Change

Gli essenziali passano dalla griglia di tile quadrati a una fila orizzontale scorrevole di cerchi in stile storie di Instagram: anello esterno di 2 px, disco interno con la favicon, badge audio e emoji del profilo sul perimetro.

## Decisions

- `.essentials` è un flex a riga singola (`gap` 8 px, cerchi 40×40 px, `flex-shrink: 0`) con scroll orizzontale, scrollbar nascosta, rotella verticale tradotta in orizzontale e sfumatura laterale da 16 px controllata da `data-overflow-left/right` (`essentialsOverflow(scrollLeft, clientWidth, scrollWidth)` con tolleranza 1 px in `essentialsLayout.ts`). Rimossi `essentialColumnCount`, `--essential-cols` e la navigazione con frecce su/giù.
- Spaziatura: `.essentials` ha padding simmetrico 4 px sopra/sotto e 6 px ai lati (fascia 48 px, 56 px col `margin-top` da 8 px); `.essentials + .sidebar-scroll` riduce il `margin-top` della lista da 8 a 2 px, così il distacco cerchi → lista è 6 px box-to-box (12 px ottici fino alla favicon), come sopra e tra le tab. Nessun separatore tra le due zone.
- Strato doppio: `.essential-tile` è l'anello (`border: 2px`, `padding: 2px`, sfondo trasparente), `.essential-avatar` il disco interno (`fill-3`), la favicon resta 18 px. Stati in ordine `unloaded` < default < hover < `active` (anello `accent`, disco `fill-1`) < `crashed` (`profile-orange`); focus `0 0 0 3px var(--focus-ring)`; `unloaded` favicon `opacity: 0.6` senza grayscale (anello `separator`, disco `fill-4`).
- Badge: audio 16 px in alto a destra a `top/right -2px`, emoji del profilo (da `TabProfileEmoji`, sostituisce il vecchio pallino colorato) a `right/bottom -2px`, entrambi `z-index: 2` fuori dall'`overflow: hidden` del disco.
- Drop: barretta `accent` di 2 px centrata nel gap (`top/bottom 6px`), dropzone a capsula alta 40 px con stato `.drop-active` durante il drag. Tastiera: frecce sinistra/destra, Home, End, `scrollIntoView({ inline: 'nearest' })` su focus e tab attivo (istantaneo con `prefers-reduced-motion`).
- `data-testid`, `data-tab-id` e classi di stato/drag invariati. Nessun hex fuori da `tokens.css`.

## Files

- `src/features/spaces/renderer/essentialsLayout.ts` (modified)
- `src/features/spaces/renderer/essentialsLayout.test.ts` (modified)
- `src/features/spaces/renderer/EssentialsGrid.tsx` (modified)
- `src/app/renderer/sidebar/sidebar.css` (modified)
- `e2e/tests/essentials.spec.ts` (modified)
- `README.md` (modified)

## Verification

- `vitest run` (39 file, 233 test) ok; `tsc` web e node ok; ESLint e `check-tokens.mjs` ok. E2E aggiornato ma non eseguito su questo host (serve Electron sul Mac).
