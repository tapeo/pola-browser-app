## Change

Sidebar folders: tabs and sibling folders now share the same column, each nesting level indents by 20px and every open folder draws a vertical guide line, so it is clear which tabs belong to which folder.

## Decisions

- Before, tabs got 26px of extra indent on top of the folder-children padding, so a tab directly inside `bookmarks` sat under the name of its sibling folder `games`. The extra indent (`.tab-row-small`, `small` prop of `TabRow`) is gone.
- `drop-indent` is now the indent of each nested level (default 20, was 26 for the tab only). A user theme that sets it keeps working, with the value applied per level.
- The drag indicator no longer overrides `--drop-indent`, which also shifted the row content during a drag. It sets the unitless `--drop-depth` instead and the line is `left: space-3 + depth * drop-indent`.
- The folder icon is 16px wide (the svg stays 14px), `.folder-header` gap is `space-4`, so folder names align with tab titles.
- The active tab shown under a collapsed folder is wrapped in `.folder-children`, so it keeps the indent and the guide line.
- Guide line: `.folder-children::before`, themable with three new tokens: `folder-guide` (default `separator`), `folder-guide-hover` (default `label-3`, while the folder header is hovered) and `folder-guide-width` (default 1px, 0 hides the line). The colours are derived tokens, so regions and parts re-emit them like `folder-icon`.
- Rejected: arrows next to folders, tabs before subfolders, a background colour per folder.

## Files

- `src/app/renderer/sidebar/sidebar.css`, `FolderItem.tsx`, `TabRow.tsx`, `dropMark.ts`
- `token-registry.ts` (`folder-guide*`), `tokens.generated.css`, `docs/themes.md`, `docs/design.md`
- `e2e/tests/features.spec.ts`: new alignment test

## Verification

On the client: `tsc` (node and web), `check-tokens`, `vitest` (1173 passed), Playwright `features`, `tab-drop` and `tabs` (39 passed, including the new alignment test). Not checked by eye: five nesting levels at minimum sidebar width, open/close animation, drag in and out of a subfolder, High Contrast theme.
