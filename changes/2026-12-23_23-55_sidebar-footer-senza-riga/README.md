## Change

Removed the separator line above the sidebar footer: it doubled the media bar border.

## Decisions

- `.sidebar-footer` keeps a `transparent` top border: no layout shift, themes can still color it (Haze does).
- Dune's own rule hiding that border was redundant and is gone.

## Files

- `src/app/renderer/sidebar/sidebar.css` (modified)
- `src/features/themes/main/builtin/dune.ts` (modified)
