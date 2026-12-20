## Change

Spostato lo stato della RAM da sidebar/popover a `Settings › Memory`, con un testo discreto nello stato senza tab attiva che apre quella sezione; rimossi barra pinnata, popover, scorciatoia e voce di menu della versione precedente.

## Decisions

- `settings.showMemoryBar` (e migrazione v7) eliminata; `settings` slice torna versione 6. Rimossi blocco `memory-bar` da `themeLayout`, parte `memory-bar` da `part-registry`, chiavi icona `pin`/`pinOff` e relativo CSS in `sidebar.css`.
- Restano solo `memory.snapshot` (`{ includeTabs }`) e `memory.unloadInactive` in `src/features/memory/main`; nessun dato RAM in `ViewState`, nessun polling quando i consumer non sono visibili.
- `MemorySection` (lazy in `Settings.tsx`, dopo Statistics) usa le classi `.stats-*` di `settings.css`; aggiorna ogni 2.5 s mentre visibile, click su riga attiva la tab e chiude Settings (`shell.closeSettings`), `Unload` per tab via `tabs.unload`.
- `EmptyMemoryHint` nel `.content-placeholder` solo con `activeTabId === null` e fuori HTML fullscreen; totali-only ogni 6 s, click invoca `shell.openSettings` `{ section: 'memory' }`. Il click funziona perché la `WebContentsView` del New tab panel copre solo la card in alto, non l'angolo in basso a sinistra.
- Deep link Settings: `shell.openSettings` accetta `{ section }` opzionale e valida contro `SECTIONS_WITH_DEEP_LINK`; `settingsSection`/`settingsSectionRequest` in `ViewState` sono stato runtime di shell, non persistito. Nuovo comando `shell.closeSettings`.
- Nessuna scorciatoia né voce `Window › Memory`: si entra da `⌘,` → Memory o dal testo nello stato vuoto.

## Files

- `src/features/memory/main/index.ts` (modified, rimossi toggle/view/hold/context menu)
- `src/features/memory/renderer/{MemorySection.tsx,EmptyMemoryHint.tsx,useMemorySnapshot.ts,index.ts}` (created/modified); `MemoryBar.tsx`, `MemoryPopover.tsx` (deleted)
- `src/app/renderer/sidebar/Sidebar.tsx`, `sidebar.css` (modified)
- `src/app/renderer/settings/Settings.tsx`, `settings.css` (modified)
- `src/features/shell/main/index.ts`, `keybindings/main/index.ts` (modified)
- `src/shared/common/{types.ts,settings.ts,settings.test.ts,themeLayout.ts,icons.ts}` (modified)
- `src/features/themes/main/{part-registry.ts,resolve.test.ts,parts.test.ts}`, `src/features/sync/{main/apply.test.ts,main/engine.test.ts,main/payload.test.ts,shared/scope.test.ts}` (reverted)
- `docs/architecture.md`, `docs/design.md` (modified)

## Verification

- `pnpm typecheck`, `pnpm lint`, `pnpm test` (104 file, 693 test) verdi su macOS.
