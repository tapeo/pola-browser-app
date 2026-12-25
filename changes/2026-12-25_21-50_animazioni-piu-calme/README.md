## Change

The launch glow, the sliding selection and the download completion move less and no longer jump.

## Decisions

- selection: only `transform` moves, at most 220 ms with a gentle curve; rows more than three apart or with a different indent cross-fade; the clicked row fades its hover background instead of losing it at once
- downloads: the falling file is gone; the ring closes and the arrow turns into a check for 1.4 s; the finished bar keeps the height of the active one; progress moves linearly between updates
- glow: a light behind the sidebar that only changes opacity, drawn by the sidebar page once it is idle, instead of a window-sized view that blocked clicks; `shell.claimLaunchGlow` grants it once per launch

## Files

- `src/features/spaces/renderer/useSelectionSlide.ts`, `selectionMotion.ts`, `selectionMotion.test.ts`
- `src/features/downloads/renderer/DownloadBar.tsx`, `e2e/tests/download-button.spec.ts`
- `src/features/shell/main/launchGlow.ts`, `launchGlow.test.ts`, `index.ts`, `src/features/tabs/main/manager.ts`
- `src/app/renderer/sidebar/useLaunchGlow.ts`, `Sidebar.tsx`, `sidebar.css`, `e2e/tests/launch-glow.spec.ts`
- `src/shared/renderer/ui/components.tsx`, `ui.css`, `useListMotion.ts`, `src/shared/common/i18n/catalog-main.ts`, `docs/features.md`
