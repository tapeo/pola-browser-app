## Change

Nuovo tema integrato `nier-automata` ("NieR: Automata") ispirato al tema omonimo di T3 Code: palette khaki/inchiostro convertita da OKLCH a hex, in entrambi gli slot, con decorazioni CSS e geometria squadrata.

## Decisions

- Colori del sorgente T3 convertiti in hex; `appearance: 'system'`, `vibrancy: false`, base top-level = modalità chiara e `variants.dark` = modalità scura (come `terminal-paper`).
- Mappatura: `canvas/chrome` → `window-bg`/`chrome-bg`, `sidebar` → `sidebar-bg`, `surfaceOverlay`/`surfaceRaised` → `panel-bg`/`text-bg` (in dark `panel-bg` è `#3b3930` per tenere `label` ≥ 7:1 richiesto dal tier `full`), `text`/`textMuted` → `label`/`label-2`, `border` → `separator`, `accent`/`accentForeground` → `accent`/`selection-text`. `label-3` e i profili chiari sono scuriti rispetto al sorgente per restare ≥ 3:1 anche su `sidebar-bg`.
- Ombre dure (`Npx Npx 0 hard`) sui token `*-shadow`; `hard` = `#b1ad96` (chiaro) / `#1c1a16` (scuro). Raggi 0 su tutti i token radius e `--radius-capsule: 0px` in `css`, più `border-radius: 0 !important` globale; font `"Helvetica Neue", Helvetica, Arial, sans-serif`; `icon-stroke-width` 1.5; `tab-unloaded-opacity` 0.6.
- CSS adattato agli hook Pola: `[data-region='content']` con griglia 5px + archi concentrici + tratteggio diagonale (SVG data URI per modalità), rumore su `sidebar` e `settings-nav`, sweep inchiostro su `[data-testid='tab-row']` / `folder-header` (attivo invertito via `.active`), bordo superiore 5px e ombra dura su `[role='menu'|'listbox'|'dialog']`, tooltip con ombra 3px, hover/selezione invertiti per `menuitem` e `option`, `h2` in maiuscoletto con quadratino in `settings-content`. Nessun riferimento a `data-theme-id` così il CSS resta valido se duplicato.
- Tier di contrasto `full`; id aggiunto a `BUILTIN_THEME_IDS`/`RESERVED_IDS`, a `BUILTIN_SOURCES` (dopo `terminal-paper`) e a `docs/themes.md`.

## Files

- `src/features/themes/main/builtin/nier-automata.ts` (created)
- `src/features/themes/main/builtins.ts`, `tokens.ts`, `builtins.test.ts`, `contrast.test.ts` (modified)
- `docs/themes.md` (modified)

## Verification

- `pnpm typecheck`, `pnpm test` (82 file, 492 test), `pnpm lint` sul client: verdi.

## Commit message

feat(themes): add built-in NieR: Automata theme
