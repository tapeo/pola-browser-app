## Change

Folders can now contain other folders (nested up to 5 levels), by dragging a folder header onto another folder or via the folder context menu.

## Decisions

- `Folder` gets `parentId: string | null`; spaces slice moves to version 2 with `migrateSpacesSlice` (v1 folders become top-level) and `repairFolderTree` on startup clears missing, other-space, self and looped parents and renumbers every sibling group. No manual migration step.
- `order` is scoped to siblings (same `spaceId` and `parentId`); folder order stays separate from pinned tabs. Subfolders are always listed above a folder's own tabs.
- Max depth is 5 (`MAX_FOLDER_DEPTH`), enforced on move and create; cycle moves (into itself or a descendant) and cross-space parents are refused.
- `spaces.moveFolder` gains an optional `parentId` (absent keeps the current parent); `spaces.createFolder` gains an optional `parentId`. Both validate in main and write nothing when the move is refused or changes nothing.
- Drag on a folder header: top quarter = before, middle half = into (falls back to before/after by upper/lower half when nesting is not allowed), bottom quarter = after; the area under the header is "into". Dropping on the pinned root area moves a folder back to the top level at the end. `drop-section` marks "into".
- Inner folder targets stop propagation so they win over parent folders for both folder and tab drags.
- Folder context menu: New subfolder (disabled at max depth), Move up / Move down among siblings, Move to submenu (Top level + full-path entries; current parent disabled), Rename, Delete folder. "New folder here" on a tab creates the folder inside the tab's folder (or beside it at max depth) and expands a collapsed parent.
- Deleting a folder lifts its direct subfolders into its slot and appends its direct tabs to the parent (pinned root for top-level folders); renumbers the affected groups.
- Counts include tabs in subfolders; a collapsed folder still shows the active tab if it is anywhere inside it.
- `visibleOrder` walks the tree in sidebar order (subfolders, then own tabs), followed by pinned root and regular tabs.
- Deferred: moving folders between spaces, auto-expanding a collapsed folder on drag hover, mixing tabs and subfolders in one shared order, keyboard reordering, deleting a folder with everything inside it, splitting `spaces/main/index.ts` (over 1200 lines).

## Files

- `src/shared/common/types.ts` (modified)
- `src/features/spaces/shared/folderTree.ts` (created)
- `src/features/spaces/shared/folderTree.test.ts` (created)
- `src/features/spaces/main/folderState.ts` (created)
- `src/features/spaces/main/folderState.test.ts` (created)
- `src/features/spaces/main/state.ts` (modified)
- `src/features/spaces/main/state.test.ts` (modified)
- `src/features/spaces/main/index.ts` (modified)
- `src/features/spaces/main/import-plan.ts` (modified)
- `src/features/spaces/renderer/folderDrop.ts` (created)
- `src/features/spaces/renderer/FolderNewInput.tsx` (created)
- `src/features/spaces/renderer/FolderItem.tsx` (modified)
- `src/features/spaces/renderer/SpaceTree.tsx` (modified)
- `src/app/renderer/sidebar/sidebar.css` (modified)
- `e2e/tests/features.spec.ts` (modified)

## Verification

- On the Mac: `pnpm typecheck`, `pnpm lint`, `pnpm build`, `pnpm test` (122 passed).
- `npx playwright test -c e2e/playwright.config.ts tests/features.spec.ts` (11 passed, including new "nests folders by drag and context menu path") and `tests/tabs.spec.ts` (8 passed).
