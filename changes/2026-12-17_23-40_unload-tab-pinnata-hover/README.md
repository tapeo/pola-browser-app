## Change

Hovering a loaded pinned tab row now shows the «−» unload button, so an inactive loaded pinned tab can be unloaded without activating it first; an unloaded pinned tab shows no action.

## Decisions

- Reverses the inactive-pinned rule from `2026-12-17_10-48_unload-tab-pinnata-inattiva`: `TabRow` renders the action slot for regular rows and for pinned/essential rows whose runtime is loaded. Pinned/essential loaded rows show «−» `tabs.unload` on hover, focus or active; regular rows show × `tabs.close`.
- Unloading an inactive pinned tab leaves the current active tab unchanged; hovering it afterwards shows no action.

## Files

- `src/features/spaces/renderer/TabRow.tsx` (modified)
- `e2e/tests/tabs.spec.ts` (modified)
- `README.md` (modified)

## Verification

Da completare.
