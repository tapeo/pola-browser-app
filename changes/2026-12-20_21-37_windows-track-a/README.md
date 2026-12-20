## Change

Track A Windows: chrome finestra con `titleBarOverlay`, top bar `chrome-top` da 32px, materiali Mica/Tabbed su Windows 11 con fallback opaco su Windows 10, colori di sistema Windows e CSS `[data-platform="win32"]`.

## Decisions

- `ShellWindowDriver` espone `topChromeHeight`, `supportsNativeBackdrop`, `configureWindow`, `applyWindowTheme`, `mainWindowChromeOptions(theme)` e `auxiliaryWindowChromeOptions(position, theme)`; macOS resta `hiddenInset` + vibrancy, Linux neutro, Windows usa `titleBarStyle: 'hidden'` + `titleBarOverlay` trasparente con `symbolColor` del tema.
- Windows 11: `backgroundMaterial: 'tabbed'` da build 22621, `'mica'` da 22000, `backgroundColor: '#00000000'`. Windows 10 o backdrop non disponibile: `supportsNativeBackdrop() === false`, sfondo opaco e `data-backdrop="opaque"` nel renderer.
- Region `chrome-top` in `LayoutRegistry`: `0` su macOS/Linux, `WINDOWS_TITLEBAR_HEIGHT = 32` su Windows, azzerata in HTML fullscreen. `layout.ts` sposta tab/panel/panelView sotto `chromeTop`; `ViewState` espone `windowChromeTop` e `nativeBackdrop`.
- Bounds overlay (`sidebarPeek`, side panel resizer, tab drop) tengono conto di `chromeTop`.
- `themes.updated` sul bus e `nativeTheme` aggiornano overlay e sfondo finestre principali e ausiliarie.
- `appearance` Windows normalizza l'accent `RRGGBBAA`, usa i colori Win32 in High Contrast e sottoscrive `accent-color-changed`/`color-changed`.
- CSS: variabili `--win-titlebar-height: 32px`, `--win-overlay-width: 138px`, header ausiliari con padding per i pulsanti overlay; font mono Windows; `--border-hairline` a 1px sotto 1.5dppx.

## Files

- `src/features/shell/main/{platform,platform.darwin,platform.win32}.ts`, `index.ts`, `sidebarPeekBounds.ts` (+ test) (modified)
- `src/features/appearance/main/platform.win32.ts` (modified), `platform.test.ts` (created)
- `src/features/side-panel/main/resizerBounds.ts` (+ test), `src/features/spaces/main/tabDropBounds.ts` (+ test) (modified)
- `src/features/themes/main/index.ts`, `tokens.ts`, `src/shared/renderer/ui/{tokens.css,tokens.generated.css}` (modified)
- `src/shared/common/{constants,platform,types}.ts`, `src/shared/main/layout.ts` (+ test), `src/shared/renderer/theme.ts` (modified)
- `src/app/renderer/sidebar/{Sidebar.tsx,sidebar.css,useLayoutMotion.ts}`, `settings/settings.css`, `downloads/downloads.css`, `src/features/onboarding/renderer/onboarding.css` (modified)

## Verification

`pnpm typecheck`, `pnpm lint`, `pnpm test` (126 file, 818 test), `pnpm build` sul Mac. Da verificare a mano su Windows 10/11 reale a 100%/125%/150% DPI.
