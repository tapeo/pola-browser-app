## Change

Un tab il cui WebContents viene distrutto dalla pagina stessa (per esempio `window.close()` in una pagina di estensione) resta in sidebar e la X non lo chiude più: ora viene rimosso come in Chrome, e la chiusura non può fallire per una view già morta.

## Decisions

- `RuntimeEntry` memorizza `webContentsId` alla creazione; `webContents.once('destroyed')` chiude il tab con `tabs.close` sul tick successivo e rimuove la view.
- Durante la chiusura della finestra/app (`isMainWindowClosing()` in shell) l'evento `destroyed` non chiude i tab, così la sessione persistita non perde i tab allo shutdown.
- `destroyView`, `unloadTab` e `callTabRemovedHook` usano l'id memorizzato e saltano hook/close se il WebContents è già distrutto; gli eventi `tab.view-created`/`tab.view-destroyed` portano `webContentsId`.
- `listRuntimes` espone `webContentsId` e `findTabIdByWebContents` non legge più `.id` da entry morte.
- `closeTabInternal` prosegue anche se il teardown della view lancia; `EventBus.emit` isola gli errori dei listener.

## Files

- `src/features/tabs/main/manager.ts` (modified)
- `src/features/shell/main/index.ts` (modified)
- `src/features/extensions/main/runtime.ts` (modified)
- `src/features/media/main/index.ts` (modified)
- `src/features/find/main/index.ts` (modified)
- `src/shared/main/events.ts` (modified)
- `src/features/spaces/main/index.ts` (modified)
- `e2e/tests/features.spec.ts` (modified)

## Verification

- `pnpm typecheck`, `pnpm lint`, `pnpm test` (206 passed).
- E2E: nuovo test `extensions: a page closing itself removes its tab` e `persistence: restart keeps structure and unloaded tabs` passati; `tabs.spec.ts` 9 passati con test pinned flaky alla prima esecuzione e verde isolato.
