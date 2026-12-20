## Change

La lista della sidebar non mostra più la scrollbar nativa chiara su tema scuro: binario trasparente, pillola sottile da 6 px (4 px visibili) che compare solo su hover o durante lo scorrimento, sfumature morbide in alto e in basso quando c'è altro contenuto, e nessuno spostamento orizzontale delle righe tra lista corta e lista lunga.

## Decisions

- `color-scheme` dichiarato in `tokens.css` per `:root`, tema di sistema scuro, `data-theme='dark'` e `data-theme='light'`, così i controlli nativi seguono il tema.
- Nuovi token semantici `--scrollbar-thumb` e `--scrollbar-thumb-hover`, agganciati a `--label-3` e `--label-2`; aggiunti a `COLOR_TOKENS` così i temi personalizzati possono sovrascriverli e li ereditano automaticamente.
- Stile scrollbar condiviso in `ui.css` (pseudo-elementi `::-webkit-scrollbar`, binario trasparente, nessuna freccia, bordo interno trasparente da 1 px e `background-clip: content-box`, hover/active più marcato); `.spaces-row` mantiene il proprio `display: none`.
- `.sidebar-scroll`: `scrollbar-gutter: stable` da 6 px, margine destro esteso a -6 px e padding destro 0 così le righe restano allineate al bordo destro di `UrlBar` ed `EssentialsGrid`; padding inferiore ridotto a `--space-2` per bilanciare lo spazio sopra il footer.
- Pillola della sidebar nascosta a riposo (trasparente) e mostrata dalla classe `.sidebar-scroll-visible`; `SidebarScroll` in `Sidebar.tsx` tiene lo stato di hover e di scorrimento (timer di 700 ms) e calcola con `ResizeObserver`/`MutationObserver` l'overflow in alto e in basso per attivare le maschere con `data-overflow-top`/`data-overflow-bottom`.
- `.sidebar-resizer` centrato sul divisore (`left: sidebarWidth - 3`) per lasciare 4 px tra la pillola e la sidebar e evitare conflitti con il trascinamento.
- Transizione della pillola disattivata con `prefers-reduced-motion: reduce`; contenitori secondari (`extensions-menu`, `settings-nav`, `settings-content`, `suggestion-list-panel`, `downloads-list`) ereditano lo stile condiviso.

## Files

- `src/shared/renderer/ui/tokens.css` (modified)
- `src/shared/renderer/ui/ui.css` (modified)
- `src/features/themes/main/tokens.ts` (modified)
- `src/app/renderer/sidebar/sidebar.css` (modified)
- `src/app/renderer/sidebar/Sidebar.tsx` (modified)

## Verification

- `pnpm typecheck`, `pnpm lint`, `pnpm test` (36 file, 206 test) e `pnpm build` superati.
- Prova in Chromium con i CSS reali: scrollbar larga 6 px, righe allineate a `UrlBar` (bordi 10–210 px con sidebar 220 px) sia con lista corta sia lunga, pillola visibile da 4 px (211–214 px) solo con lo stato attivo, nessuna pillola a riposo.
- `pnpm e2e` non eseguibile in questo ambiente Linux: Electron non parte per `libgtk-3.so.0` mancante; da provare sul Mac.
