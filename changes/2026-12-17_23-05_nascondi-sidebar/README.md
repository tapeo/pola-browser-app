## Change

Possibilità di nascondere la tab sidebar: ⌃⌘S, il pulsante nella riga di navigazione e View › Show or hide sidebar.

## Decisions

- Comando `shell.toggleSidebar` (titolo `Show or hide sidebar`, categoria `Pola`, scope `browser`, default `Ctrl+Cmd+S`): lo dà anche a Impostazioni › Scorciatoie e al menu View. ⌃⌘S perché Finder, Mail e Note usano lo stesso tasto per la sidebar; ⌘S è evitato perché le pagine lo usano per salvare.
- Il campo `sidebarVisible` (default `true`) sta nella slice `settings`, ora versione 6; si sincronizza come gli altri campi della slice. La migrazione v5 imposta anche `currentVersion = 5` prima del blocco v6.
- Nascosta: sidebar e resizer non sono renderizzati, il tab prende tutta la larghezza (nessun divider sul lato sidebar), il placeholder tiene solo il bordo verso il pannello aperto. Sui temi con sidebar a destra vale lo stesso specchiato.
- Niente reveal al passaggio del mouse. Con la sidebar nascosta i semafori macOS sono nascosti (`setWindowButtonVisibility(false)`): la finestra non si può trascinare finché non si riapre la sidebar. Documentato in `docs/keybindings.md`.
- Hold temporaneo: `LayoutRegistry.setSidebarHold(owner, held)` tiene la sidebar visibile per il chooser delle passkey (owner `webauthn`), altrimenti il tab copre il renderer che lo disegna.
- `sidebarInset(width, shown)` in `src/shared/common/sidebar.ts` sostituisce `sidebarWidth + 1` in FindBar, PanelHeader e PanelResizer; l'onboarding usa `layout.compute().sidebarWidth`.
- `shell.toggleSidebar` non fa nulla in HTML5 full screen.
- Il pulsante nella riga di navigazione mostra `panelLeftClose` o `panelRightClose` in base al lato della sidebar.
- Il pulsante `Hide sidebar (⌃⌘S)` come il side panel; il ritorno col mouse è solo dal menu View.

## Files

- `src/shared/common/types.ts` (modified)
- `src/shared/common/settings.ts` (modified)
- `src/shared/common/settings.test.ts` (modified)
- `src/shared/common/sidebar.ts` (created)
- `src/shared/common/sidebar.test.ts` (created)
- `src/shared/common/icons.ts` (modified)
- `src/shared/renderer/ui/Icon.tsx` (modified)
- `src/shared/main/layout.ts` (modified)
- `src/shared/main/layout.test.ts` (modified)
- `src/features/shell/main/index.ts` (modified)
- `src/features/shell/main/sidebar.ts` (created)
- `src/features/keybindings/main/index.ts` (modified)
- `src/features/webauthn/main/index.ts` (modified)
- `src/features/onboarding/main/index.ts` (modified)
- `src/features/find/renderer/FindBar.tsx` (modified)
- `src/features/side-panel/renderer/PanelHeader.tsx` (modified)
- `src/app/renderer/panelresizer/PanelResizer.tsx` (modified)
- `src/app/renderer/sidebar/Sidebar.tsx` (modified)
- `src/app/renderer/sidebar/sidebar.css` (modified)
- `src/features/sync/shared/scope.test.ts` (modified)
- `src/features/sync/main/engine.test.ts` (modified)
- `src/features/sync/main/apply.test.ts` (modified)
- `src/features/sync/main/payload.test.ts` (modified)
- `docs/keybindings.md` (modified)
- `e2e/tests/features.spec.ts` (modified)

## Verification

- `pnpm typecheck`, `pnpm test` (83 file, 503 test), `pnpm lint` e `pnpm build` sul client: tutti verdi.
- E2E `features.spec.ts -g "sidebar: hide and show"` sul client: passato.
