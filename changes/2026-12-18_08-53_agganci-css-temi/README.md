## Change

Rende i CSS dei temi una parte di prima classe: agganci stabili `data-window`/`data-part` con stati, errori del sanitizer con costrutto e riga, tema NieR migrato agli agganci stabili e sezione Custom CSS nella guida con ricette copiabili.

## Decisions

- `tokens.ts` definisce `WINDOW_NAMES` + `WINDOW_DEFINITIONS`, `PART_NAMES` + `PART_DEFINITIONS` (parte, finestra, descrizione), `PART_STATES` (`active` su tab-row/essential-tile/settings-nav-item, `unloaded` su tab-row/essential-tile, `open` su folder-header). I valori degli stati sono sempre `'true'`/`'false'`.
- `data-window` è statico su `<html>` di sidebar, settings, downloads, newtab, welcome e panelresizer (`panel-resizer`); sidebaredge non usa `useThemeStyles` e resta senza. `data-part` è nei componenti elencati; non togliere `data-testid`, resta agli e2e. La lista dei tab è `data-part="tab-list"` sul contenitore `.space-tree`.
- Sanitizer: stesse regole (tutto o niente, niente URL non `data:image/`, niente backslash, costrutti bloccati), ma i messaggi dicono riga e costrutto (`css was ignored: line N ...`). La riga si conta sulla stringa `trim()` con `\n`.
- Guida: la sezione `CSS escape hatch` diventa `Custom CSS` con come viene applicata, regole/limiti, Stable hooks (tabelle parti/stati generate dal registro), cosa non raggiunge, 11 ricette con soli agganci stabili, esempio JSON valido, prestazioni/accessibilità e istruzioni AI aggiornate. `guide.test.ts` verifica anche che ogni blocco ```css passi il sanitizer e che `docs/design.md` resti sincrono (`POLA_WRITE_THEME_GUIDE=1` lo rigenera).
- Test: `hooks.test.ts` verifica che ogni `PART_NAMES` compaia come `data-part="<name>"` in un `.tsx`, che ogni html con `useThemeStyles` abbia un `data-window` di `WINDOW_NAMES` (e che i sei valori coprano `WINDOW_NAMES`); `builtins.test.ts` vieta `data-testid` e selettori di classe nel CSS dei temi inclusi (dopo aver tolto stringhe, commenti e `url(...)`).

## Files

- `src/features/themes/main/tokens.ts` (modified)
- `src/features/themes/main/token-docs.ts`, `guide.ts`, `guide-template.md`, `docs/design.md` (modified)
- `src/features/themes/main/css.ts`, `css.test.ts` (modified)
- `src/features/themes/main/guide.test.ts`, `hooks.test.ts` (created/modified)
- `src/features/themes/main/builtins.test.ts` (modified)
- `src/features/themes/main/builtin/nier-automata.ts` (modified)
- `src/app/renderer/{sidebar,settings,downloads,newtab,welcome,panelresizer}/index.html` (modified)
- `src/app/renderer/sidebar/Sidebar.tsx`, `src/features/navigation/renderer/UrlBar.tsx`, `NewTabPanel.tsx`, `src/features/spaces/renderer/{EssentialsGrid,SpaceTree,TabRow,FolderItem}.tsx`, `src/features/media/renderer/MediaBar.tsx`, `src/features/downloads/renderer/{DownloadBar,DownloadsWindow}.tsx`, `src/features/find/renderer/FindBar.tsx`, `src/app/renderer/settings/Settings.tsx` (modified)
- `src/features/themes/renderer/ThemeGuidePanel.tsx` (modified)
- `docs/themes.md` (modified)
- `e2e/tests/themes.spec.ts` (modified)

## Verification

- `pnpm typecheck`, `pnpm test` (91 file, 579 test), `pnpm lint`, `pnpm build` verdi. E2e aggiornato con tab di prova `about:blank`, hook `tab-row`/`url-bar`, ricetta 4 sul tema di prova e controllo computed style; da eseguire sul Mac con display.
