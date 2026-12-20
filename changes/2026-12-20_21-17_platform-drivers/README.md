## Change

Estratte le parti dipendenti dal sistema operativo in driver per feature, senza cambi di comportamento su macOS.

## Decisions

- Ogni feature con comportamento OS-specifico ha `platform.ts` (selezione con `resolvePlatform`) e implementazioni `platform.darwin.ts` / `platform.win32.ts`; Linux usa il driver win32 come fallback neutro.
- `keybindings/shared/platform.ts` è puro: profili dati con `reservedKeys`, `displayStyle`, `cmdAccelerator`, `closeWindowKey`; `displayKey`, `displayKeys`, `isValidKeyString`, `toElectronAccelerator` accettano `platform` (default `darwin`), `keymap.ts` propaga `platform`.
- Driver main: `shell` (opzioni chrome finestra principale/ausiliarie e traffic lights), `appearance` (colori sistema e sottoscrizioni), `keybindings` (piattaforma runtime), `updater` (supporto, firma, Applications folder), `default-browser` (Applications folder, registrazione protocolli), importers (supporto e data dir), `downloads` (piattaforma e notifica dock), `permissions` (accesso media di sistema).
- Il materiale finestra macOS (`vibrancy: 'sidebar'`, `backgroundColor: '#00000000'`) resta fissato alla creazione: non va mutato a runtime.
- `LEGACY_PLATFORM_FILES` in `eslint.config.mjs` ora contiene solo `app/main/bootstrap.ts`, `profiles/main/index.ts`, `tabs/main/manager.ts`, `webauthn/main/entitlements.ts`, `webauthn/main/index.ts`.

## Files

- `src/features/{shell,appearance,keybindings,updater,default-browser,downloads,permissions}/main/platform*.ts` (created)
- `src/features/{chrome-import,arc-import,zen-import,safari-import}/main/platform*.ts` (created)
- `src/features/keybindings/shared/platform*.ts` (created)
- `src/features/appearance/main/system-color.ts` (created)
- `src/features/*/main/index.ts`, `src/features/shell/main/sidebar.ts`, `src/features/updater/main/capability.ts`, `src/features/keybindings/main/index.ts`, `src/features/keybindings/shared/{keys,keymap}.ts`, `src/features/keybindings/renderer/KeybindingsSection.tsx`, `eslint.config.mjs`, `docs/architecture.md` (modified)

## Verification

`pnpm lint`, `pnpm typecheck`, `pnpm test` (125 file, 802 test) puliti sul Mac.
