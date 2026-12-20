## Change

Ottimizzate le performance di Electron e dell'app su tre fronti: build minificata e lazy loading, rimozione di hot path I/O/sync nel main e nei preload, riduzione di broadcast/rendering React e viste ausiliarie.

## Decisions

- `electron-vite`: `minify: true` per main/preload/renderer; `zod` e `tldts` inclusi nel bundle main (`externalizeDeps.exclude`); preload `bare` separato da `shell` (niente `injectBrowserAction` nelle view interne).
- Nuovo `src/shared/main/app-paths.ts` (`mainOutPath`) al posto di `__dirname`: i chunk dinamici del main rendono `__dirname` instabile (chunk in `out/main/chunks`). Ogni percorso runtime (preload/renderer) passa da qui.
- Preload `onView` traccia i subscriber (`pola:view-ready` a ogni sottoscrizione, `pola:view-unready` quando l'ultimo si smonta); il main invia `pola:view` solo ai renderer sottoscritti.
- Broadcast `pola:view`: niente `history`/`pageState` delle tab nel payload; `store.onChange` ignora gli slice `window` e `permissions`; `LayoutRegistry.emit` calcola lo snapshot una sola volta per frame.
- Media: heartbeat 2s solo se il frame ha media; notifica UI solo se il payload media cambia; estensioni e sync cachano manifest/token decrittati.
- Identità profilo via `--pola-profile-identity=` (additionalArguments) con fallback `sendSync`; l'avvio attende l'identity solo dei profili usati all'avvio, le tab di altri profili la attendono prima del primo load.
- Entitlements WebAuthn in cache su `userData/webauthn-entitlements.json` (chiave execPath + mtime + size) invece di `codesign` a ogni avvio.
- Importatori (Zen/Arc/Safari) registrano comandi lazy con `import()` dinamico; sezioni Settings pesanti (`Themes`, `Shortcuts`, `History`) con `React.lazy`.
- Viste `sidebaredge` e `panelresizer` riscritte in DOM puro (niente React) e `panelresizer` usa il nuovo `applyThemeView` condiviso in `shared/renderer/theme.ts`; `useThemeStyles` ora è in `shared/renderer/useThemeStyles.ts`.
- `Store.flush()` periodico asincrono con generation guard; flush sincrono resta per il quit; backup senza ri-parse del file.
- Pruning history/suggestions/statistics solo quando serve (niente update/write a vuoto allo startup); cache WeakMap in `suggestions/matcher`.
- `TabRow` memoizzato con comparatore custom e `siteLabel` memoizzato; `dropTo` stabile in `SpaceTree`.
- Statistics: timer 5s fermo quando la finestra è in background; keybindings usa `fs.watch`; tab lookup O(1) via `findTabIdByWebContentsId`.
- Listener `wheel` `{ passive: false }` mantenuto: la rimozione va valutata su macOS reale con gesture native, gli E2E (swipe trackpad) dipendono da quel percorso.

## Files

- `electron.vite.config.ts` (modified)
- `src/app/main/index.ts`, `src/app/main/features.ts` (modified)
- `src/app/preload/shell.ts` (modified), `src/app/preload/bare.ts` (created)
- `src/shared/main/app-paths.ts`, `src/shared/renderer/theme.ts`, `src/shared/renderer/useThemeStyles.ts` (created)
- `src/shared/main/layout.ts`, `src/shared/main/store.ts`, `src/shared/renderer/pola.ts` (modified)
- `src/app/renderer/{sidebaredge,panelresizer}/main.tsx` (modified); `SidebarEdge.tsx`, `PanelResizer.tsx` (deleted)
- `src/app/renderer/settings/Settings.tsx`, `sidebar/useLayoutMotion.ts`, `sidebar/Sidebar.tsx`, `downloads/Downloads.tsx`, `newtab/NewTabPage.tsx`, `tabdrop/TabDrop.tsx`, `welcome/Welcome.tsx` (modified)
- `src/features/media/{preload/shim.ts,main/index.ts}`, `extensions/main/{index.ts,registry.ts,runtime.ts}`, `sync/main/tokens.ts`, `tabs/main/{index.ts,manager.ts}` (modified)
- `src/features/profiles/{preload/identity.ts,main/index.ts}`, `webauthn/main/{entitlements.ts,index.ts,native-handler.ts}` (modified)
- `src/features/shell/main/{index.ts,sidebarPeek.ts}`, `navigation/main/index.ts`, `spaces/main/tabDrop.ts`, `side-panel/main/{index.ts,resizer.ts}` (modified)
- `src/features/keybindings/main/index.ts`, `history/main/store.ts`, `suggestions/main/{store.ts,matcher.ts}`, `statistics/main/{index.ts,store.ts}`, `downloads/main/index.ts` (modified)
- `src/features/{zen,arc,safari}-import/main/index.ts` (modified)
- `src/features/themes/main/{index.ts,hooks.test.ts}`, `themes/renderer/index.ts` (modified), `themes/renderer/useThemeStyles.ts` (deleted)
- `src/features/spaces/renderer/{TabRow.tsx,SpaceTree.tsx}` (modified)
- `e2e/tests/tabs.spec.ts` (modified)

## Verification

- `pnpm typecheck`, `pnpm lint`, `pnpm test` (102 file, 681 test) verdi.
- `pnpm build` ok su macOS: preload single-file (nessun chunk condiviso), main 601 KB minificato + chunk lazy, renderer sidebaredge 0.76 KB, panelresizer 2.26 KB.
- `pnpm e2e` su macOS: 12/12 (identity, tabs) + 57/57 (restanti suite non-headed) verdi.
