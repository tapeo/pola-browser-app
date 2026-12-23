## Change

Extensions keep working on the link preview: the active tab they see now always matches the visible page, and the Extensions menu uses the profile of the preview.

## Decisions

- Content scripts, declarativeNetRequest, webRequest, webNavigation and `scripting` already ran in previews; do not add a second registration path for them.
- `electron-chrome-extensions` has its own active tab and `addTab` always activates the tab it adds. After registering a tab that is not the visible one, `onTabCreated` selects the visible one again.
- `closePreview` and `promotePreview` call `TabManager.announceActiveTab`. Without it `chrome.tabs.query({ active: true })` returned nothing until the next tab switch.
- An extension activating a preview (`chrome.tabs.update`) activates its parent, because previews have no placement in `spaces`.
- `ExtensionsMenu` reads the profile from the preview record, not from `view.activeProfileId`, which stays on the parent.
- Extensions stay off in private previews, as in private tabs.

## Files

- `src/features/tabs/main/manager.ts` (modified)
- `src/features/extensions/main/runtime.ts` (modified)
- `src/features/extensions/renderer/ExtensionsMenu.tsx` (modified)
- `docs/{features,architecture}.md` (modified)
- `e2e/tests/link-preview-extensions.spec.ts` (created)
