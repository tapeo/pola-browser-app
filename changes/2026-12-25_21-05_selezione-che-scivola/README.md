## Change

Switching tabs slides the active background from the old sidebar row to the new one.

## Decisions

- themes style the active row itself, so the row is not changed: an empty `tab-selection-ghost` with the same `data-part` and `data-active` moves behind the rows
- while it moves the target row hides its background, shadow, border and pseudo elements (`data-selection-arriving`), then restores them without a transition
- only a change of active tab with the same structure slides; drag, essentials, space and folder changes and reduced motion do not
- positions come from `documentOffset`, not `getBoundingClientRect`, which includes the click bounce
- the state is kept in data attributes because React rewrites `className`

## Files

- `src/features/spaces/renderer/useSelectionSlide.ts` (created)
- `src/features/spaces/renderer/SpaceTree.tsx` (modified)
- `src/shared/renderer/ui/useListMotion.ts`, `src/app/renderer/sidebar/sidebar.css`, `docs/features.md` (modified)
