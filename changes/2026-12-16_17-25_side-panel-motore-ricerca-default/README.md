## Change

`⇧⌘E` with no fixed side panel URL opened the settings window; now the side panel falls back to the home page of the main search engine (Settings → Search), so the shortcut always opens the panel.

## Decisions

- `panel.url` stays empty unless the user sets a fixed URL; the effective URL is `panel.url || searchHomeUrl(searchEngine, customSearchUrl)` in `src/features/side-panel/main/index.ts`.
- `searchHomeUrl` derives the origin from the search template (`new URL(template.split('%s')[0]).origin + '/'`) and falls back to Google when custom/invalid.
- `shell.updateSettings` emits `settings.updated`; the side panel reloads the default home only when `panel.url` is empty.
- `sidePanel.setConfig` with an empty URL reloads the default home instead of doing nothing.

## Files

- `src/shared/common/url.ts` (modified)
- `src/shared/common/url.test.ts` (modified)
- `src/features/shell/main/index.ts` (modified)
- `src/features/side-panel/main/index.ts` (modified)
- `src/app/renderer/settings/Settings.tsx` (modified)

## Verification

- `pnpm test` (24 passed), `pnpm typecheck`, `pnpm lint`
