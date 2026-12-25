## Change

A completed download drops onto the Downloads button, which dips and bounces.

## Decisions

- it plays on completion only, the progress ring already covers the download itself
- `newlyCompleted` catches downloads that finish without ever being seen in progress; older, canceled and failed ones are ignored
- downloads completing while it plays do not queue another one
- nothing moves with reduced motion

## Files

- `src/features/downloads/renderer/DownloadBar.tsx`, `downloadModel.ts`, `downloadModel.test.ts` (modified)
- `src/app/renderer/sidebar/sidebar.css`, `docs/features.md` (modified)
