## Change

Tabs, essential tiles and download rows show the profile's own emoji instead of a colored dot, which was a meaningless cue.

## Decisions

- Replaces the 2026-12-16_17-24 decision ("tab and download dots keep the color").
- `.profile-dot` and its `[data-color]` rules are gone; shared `.profile-badge` in `ui.css` (12px), 11px in essential tiles and download rows.
- Shown: tab rows when not essential and profile is not default; essential tiles when profile is not default; download rows always. Missing profile renders nothing.
- Accessibility: `role="img"`, `aria-label` `${name} profile`, `title` from `profileLabel`; essential tile `aria-label` gets `, ${name} profile` appended, tooltip unchanged.
- `Profile.color` stays in the data and `nextColor()` still assigns it, but no renderer uses it. `profileColor()` in profiles main is unused, kept for a separate cleanup.

## Files

- `src/features/spaces/renderer/TabBadges.tsx` (modified)
- `src/features/spaces/renderer/TabRow.tsx` (modified)
- `src/features/spaces/renderer/EssentialsGrid.tsx` (modified)
- `src/features/downloads/renderer/DownloadsWindow.tsx` (modified)
- `src/shared/renderer/ui/ui.css`, `src/app/renderer/sidebar/sidebar.css`, `src/app/renderer/downloads/downloads.css` (modified)

## Verification

- Sul client: `pnpm typecheck`, `pnpm lint`, `pnpm test` (39 file, 229 test) puliti.
