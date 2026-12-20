## Change

Folders in the sidebar can now be reordered within a space: drag a folder header onto another folder, or use Move up / Move down in the folder context menu.

## Decisions

- Folder order stays separate from pinned root tabs: folders remain above them, with no schema change and no migration. Existing `order` values are valid input and get renumbered on every write.
- Drop indicator uses the same 2px accent line as tabs, against the target folder header: upper half = before, lower half (including tab rows) = after.
- Only other folders in the same space accept a folder drag. Pinned/regular lists, tab rows, Essentials and space icons ignore folder drags without `preventDefault` (same for a folder on itself); tab drags still work on all of them.
- The header is draggable only while not renaming. Drag state is a single tagged item (`tab` or `folder`) in `drag.ts`; `getDraggingTab()` returns null during a folder drag, so existing tab handlers must check it before `preventDefault`/`stopPropagation`.
- `spaces.moveFolder { folderId, beforeFolderId }` (`null` = end) is the authority; `deleteFolder` renumbers survivors; `createFolder` normalizes before appending.
- Deferred: one unified list of folders and pinned root tabs, moving folders between spaces, nested folders, auto-expanding a collapsed folder on tab hover, keyboard focus on folder headers.
- `SpaceTree.tsx` was split into `TabRow.tsx`, `FolderItem.tsx` and a shared `tabList.ts` helper to stay near the file-size limit.
- E2E drag uses Playwright `locator.dragTo`; it fires HTML5 drag events reliably in Electron, no `page.evaluate` fallback needed.

## Files

- `src/features/spaces/main/state.ts` (modified)
- `src/features/spaces/main/index.ts` (modified)
- `src/features/spaces/main/state.test.ts` (modified)
- `src/features/spaces/renderer/drag.ts` (modified)
- `src/features/spaces/renderer/tabList.ts` (created)
- `src/features/spaces/renderer/TabRow.tsx` (created)
- `src/features/spaces/renderer/FolderItem.tsx` (created)
- `src/features/spaces/renderer/SpaceTree.tsx` (modified)
- `src/features/spaces/renderer/EssentialsGrid.tsx` (modified)
- `src/features/spaces/renderer/SpacesFooter.tsx` (modified)
- `src/features/spaces/renderer/index.ts` (modified)
- `src/app/renderer/sidebar/sidebar.css` (modified)
- `e2e/tests/features.spec.ts` (modified)

## Verification

- On the Mac: `pnpm typecheck`, `pnpm lint`, `pnpm test` (37 passed), `pnpm build`.
- `e2e/tests/features.spec.ts` new test "reorders folders by drag and context menu" passed; the existing focus test timed out because another agent was running the e2e suite concurrently on the same Mac (unrelated to this change).
