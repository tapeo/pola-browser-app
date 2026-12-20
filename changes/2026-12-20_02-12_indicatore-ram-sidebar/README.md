## Change

Aggiunta la misura della RAM usata dai processi di Pola: popover in basso nella sidebar raggiungibile da menu e scorciatoia, con barra compatta opzionale pinnabile in Settings.

## Decisions

- Dato RAM mai in `ViewState`: `memory.snapshot` (`{ includeTabs }`) on-demand dal renderer; in `ViewState` entra solo `memory.open`.
- Polling nel renderer: 0 richieste con popover chiuso e barra spenta, 6 s (solo totali) con barra pinnata visibile, 2.5 s con breakdown con popover aperto, sospeso con `document.hidden`; barra e popover condividono lo stesso snapshot in `useMemorySnapshot` (store esterno) così i totali restano coerenti.
- `memory.toggle` (`Alt+Cmd+M`, Window menu) apre/chiude il popover e tiene la sidebar aperta con `layout.setSidebarHold('memory', …)`; chiusura anche da `memory.setOpen` (Escape, click esterno, blur, attivazione tab).
- `settings.showMemoryBar` (default `false`, migrazione settings v7) pinnabile da Settings › General o dal pulsante nel popover; blocco `memory-bar` in `themeLayout` sopra `sidebar-footer` e parte `memory-bar` nel `part-registry`; tasto destro sulla barra la nasconde.
- Il popover resta dentro la larghezza della sidebar (una `WebContentsView` della tab copre il contenuto): sheet ancorato sopra footer o barra pinnata; `memory.unloadInactive` scarica via comando `tabs.unload` tutte le tab caricate tranne attiva, docked e audible.
- Metriche: `app.getAppMetrics()` somma `workingSetSize` (KB × 1024); tab raggruppate per PID (`webContents.getOSProcessId()`) per non contare due volte lo stesso processo; `Browser & GPU` = totale − processi Tab. Totale stimato, non `phys_footprint`.
- Nuove chiavi icona `pin` e `pinOff` in `shared/common/icons.ts`; `docs/design.md` rigenerato con `POLA_WRITE_THEME_GUIDE=1`.

## Files

- `src/features/memory/main/index.ts`, `usage.ts`, `usage.test.ts` (created)
- `src/features/memory/renderer/index.ts`, `MemoryBar.tsx`, `MemoryPopover.tsx`, `useMemorySnapshot.ts` (created)
- `src/features/memory/shared/memory.ts`, `memory.test.ts` (created)
- `src/app/renderer/sidebar/Sidebar.tsx`, `sidebar.css`, `src/app/renderer/settings/Settings.tsx` (modified)
- `src/shared/common/types.ts`, `settings.ts`, `settings.test.ts`, `themeLayout.ts`, `icons.ts` (modified)
- `src/features/shell/main/index.ts`, `keybindings/main/index.ts`, `themes/main/part-registry.ts`, `themes/main/resolve.test.ts`, `parts.test.ts` (modified)
- `src/app/main/features.ts`, `eslint.config.mjs`, `docs/architecture.md`, `docs/design.md` (modified)
- `src/features/sync/main/apply.test.ts`, `engine.test.ts`, `payload.test.ts`, `shared/scope.test.ts` (modified, fixture `showMemoryBar`)

## Verification

- `pnpm typecheck`, `pnpm lint`, `pnpm test` (104 file, 693 test) verdi su macOS.
