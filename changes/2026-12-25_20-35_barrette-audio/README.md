## Change

Playing tabs and essentials show animated audio bars instead of a static speaker icon.

## Decisions

- the badge is visible whenever a tab plays or is muted, no longer only on hover or on the active tab
- hover or keyboard focus swaps the bars for the speaker icon; muted tabs keep the muted icon
- the bars move with `transform` only, stop after about five seconds and do not move with reduced motion: looping them raised CPU use from about 3% to about 40% of a core with Glass on a Mac
- `IconButton` accepts children that replace its icon

## Files

- `src/features/spaces/renderer/TabBadges.tsx` (modified)
- `src/shared/renderer/ui/components.tsx` (modified)
- `src/app/renderer/sidebar/sidebar.css` (modified)
- `docs/features.md` (modified)
