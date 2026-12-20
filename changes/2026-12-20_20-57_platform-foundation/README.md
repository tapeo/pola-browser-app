## Change

Primitive condivise di piattaforma e regola ESLint per isolare le parti che dipendono dal sistema operativo, senza cambi di comportamento su macOS.

## Decisions

- `src/shared/common/platform.ts` è puro: `PolaPlatform`, `resolvePlatform`, `platformCapabilities`, `platformCopy`, `isWindowsDrivePath`, `sanitizeFilename(name, platform)`.
- `src/shared/main/fs-atomic.ts`: `writeFileAtomic`/`writeFileAtomicSync` e `renameWithRetry`/`renameSyncWithRetry` con retry su `EPERM`/`EBUSY` (25/50/100/200 ms).
- `src/shared/renderer/platform.ts` imposta `document.documentElement.dataset.platform`; chiamato all'avvio di ogni entry renderer.
- `process.platform` vietato da ESLint (`no-restricted-properties`) tranne in `**/platform.ts`, `**/*.darwin.ts`, `**/*.win32.ts`, test, `src/app/preload/**` e nei file legacy elencati in `LEGACY_PLATFORM_FILES` dentro `eslint.config.mjs`; rimuoverli man mano che le feature migrano al driver.

## Files

- `src/shared/common/platform.ts` (created)
- `src/shared/common/platform.test.ts` (created)
- `src/shared/main/fs-atomic.ts` (created)
- `src/shared/main/fs-atomic.test.ts` (created)
- `src/shared/renderer/platform.ts` (created)
- `src/shared/renderer/platform.test.ts` (created)
- `src/shared/main/store.ts` (modified)
- `src/features/sync/main/apply.ts` (modified)
- `src/features/keybindings/main/index.ts` (modified)
- `src/features/downloads/main/index.ts` (modified)
- `src/app/renderer/*/main.tsx` (modified)
- `eslint.config.mjs` (modified)
- `docs/architecture.md` (modified)

## Verification

`pnpm lint`, `pnpm typecheck`, `pnpm test` (123 file, 798 test) puliti sul Mac.
