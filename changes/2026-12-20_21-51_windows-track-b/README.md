## Change

Track B Windows: keybindings idiomatiche senza collisioni con filtro AltGr, hint scorciatoie dinamici, Cloud Sync che non condivide `keybindings.json` tra OS e copy UI platform-aware.

## Decisions

- `resolveDefaultKeys(commandId, registered, platform)` in `keybindings/shared/platform*.ts` applica gli override Windows senza toccare i default macOS: tab `Ctrl+1..9`, spazi `Alt+1..9`, sidebar `Ctrl+Shift+S`, downloads `Ctrl+J`, PiP `Alt+Shift+P`, devtools `Ctrl+Shift+I`/`F12`, cronologia `Alt+Left/Right`, tab `Ctrl+PageDown/PageUp`, reload/hardReload/find con alternative F5/F12/F3. Nessun default `Ctrl+Alt+<tasto>`.
- `normalizeInput` ignora `AltGraph` e i caratteri composti non-ASCII da `Ctrl+Alt` su Windows; `before-input-event` passa `altGraph`.
- Menu applicativo rimosso (`Menu.setApplicationMenu(null)`) quando `!hasGlobalMenuBar`.
- Hint UI da `shared/common/shortcuts.ts` e `shared/renderer/platform.ts` (`shortcutForCommand`, `formatShortcutKey`, `withShortcutTitle`); niente glifi hardcoded.
- Cloud Sync: `syncsKeybindingsFile(platform)` è `true` solo su `darwin`; su Windows/Linux `files.keybindings` è `null` in upload e non viene sovrascritto in download; `formatVersion: 1` e `contentHash` invariati.
- Testi e nomi dispositivo da `syncTextsFor(platform)` e `sanitizeDeviceName`; copy UI (License, Downloads, Onboarding, Themes, Default browser, Updater, History, Memory, Statistics) tramite `platformCopy`/`currentPlatformCopy`.

## Files

- `src/features/keybindings/shared/{platform,platform.darwin,platform.win32,keys,platform.test}.ts`, `keybindings/main/index.ts`, `keybindings/renderer/KeybindingsSection.tsx` (modified/created)
- `src/shared/common/shortcuts.ts` (+ test), `src/shared/renderer/platform.ts` (created/modified)
- `src/features/sync/{main/platform.ts,main/platform.test.ts,main/payload.ts,main/apply.ts,main/store.ts,main/engine.ts,shared/scope.ts,shared/texts.ts,renderer/CloudSyncSection.tsx}` (created/modified)
- `src/features/{license,downloads,onboarding,themes,default-browser,updater,history,memory,statistics}/**` (modified)
- `src/app/renderer/sidebar/Sidebar.tsx`, `src/app/renderer/settings/{Settings,StatisticsSection}.tsx` (modified)

## Verification

`pnpm typecheck`, `pnpm lint`, `pnpm test` (128 file, 827 test), `pnpm build` sul Mac.
