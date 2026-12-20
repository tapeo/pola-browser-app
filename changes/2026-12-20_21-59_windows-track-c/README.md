## Change

Track C Windows: default browser, importers Chrome/Arc/Zen con Safari nascosto su non-macOS, nomi download NTFS e `tildifyPath` Windows.

## Decisions

- `default-browser` Windows: `ms-settings:defaultapps?registeredAppUser=Pola` con fallback `ms-settings:defaultapps` dopo registrazione best-effort `http`/`https`; `second-instance` porta in primo piano la finestra anche senza URL; `isRejectedLaunchScheme()` non scarta i path con drive letter (`C:\...`, `d:/...`) e non li risolve rispetto a `baseDir`.
- Importers: driver `platform.darwin.ts` / `platform.win32.ts` / `platform.ts` con fallback Linux non supportato. Chrome: `%LOCALAPPDATA%\Google\Chrome\User Data`. Arc: scansione `%LOCALAPPDATA%\Packages\TheBrowserCompany.Arc_*\LocalCache\Local\Arc` preferendo la cartella con `StorableSidebar.json`, fallback `%LOCALAPPDATA%\Arc`. Zen: `profiles.ini` con separatori `[\\/]+` e matching case-insensitive su NTFS.
- Safari import nascosto via `currentPlatformCapabilities().supportsSafariImport` in Settings e Onboarding, senza chiamare `useSafariImport()` fuori da macOS.
- Copy "not found" platform-aware: `chromeNotFoundMessage`, `arcNotFoundMessage`, testi Zen con `this Mac`/`this PC`/`this computer`.
- Downloads: `resolveUniqueDownloadPath`/`reservedPathKey` in `downloads/main/paths.ts`; `reservedPaths` case-insensitive su `win32`. `tildifyPath` gestisce backslash, home case-insensitive e separatori finali mantenendo POSIX invariato.

## Files

- `src/features/default-browser/main/{index,launch-urls,platform,platform.win32}.ts` (+ test) (modified)
- `src/features/{chrome-import,arc-import,zen-import}/{main,renderer,shared}/**` (+ platform test) (modified/created)
- `src/features/downloads/main/{index,platform}.ts`, `main/paths.ts` (+ test) (modified/created)
- `src/app/renderer/settings/ImportSection.tsx`, `src/features/onboarding/renderer/ImportStep.tsx` (modified)
- `src/shared/common/format.ts` (+ test) (modified)

## Verification

`pnpm typecheck`, `pnpm lint`, `pnpm test` (132 file, 848 test), `pnpm build` sul Mac.
