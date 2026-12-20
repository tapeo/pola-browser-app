## Change

The tab context menu now shows `Picture-in-Picture` only when the tab has a video playing or loaded, and YouTube PiP stopped failing after a couple of seconds.

## Decisions

- Media state is kept per frame (`mediaByTab`: tabId → processId:routingId → state) and `bestFrameState` picks the frame with video/audio and freshness. Iframe reports without media (e.g. YouTube's accounts iframe) no longer overwrite the tab's media frame, so `media.pip`, the media bar and `media:cmd` keep targeting the real media frame.
- `media` exports `hasPictureInPicture(tabId)` (`hasVideo` + fresh state); `app/main` injects it into `spaces` with `setTabPictureInPictureResolver` (same pattern as the keybindings resolver).
- The shim's 2s heartbeat clears `lastReport` before reporting, so the 15s freshness window no longer expires on a steady playing YouTube video.
- The context menu item runs `media.pip` with the tab id; it is hidden for tabs without media, including unloaded pinned tabs.

## Files

- `src/features/media/main/index.ts` (modified)
- `src/features/media/preload/shim.ts` (modified)
- `src/features/spaces/main/index.ts` (modified)
- `src/app/main/index.ts` (modified)
- `docs/architecture.md` (modified)

## Verification

- `pnpm typecheck`, `pnpm lint`, `pnpm test` (24 passed) on the server.
- `pnpm build` and `pnpm e2e` (17 passed) on the Mac; manual YouTube check: `Picture-in-Picture` menu item present on the video tab and absent on a plain tab, menu click and ⌥⌘P enter PiP after 3s idle.
