## Change

Web Push works: sites can subscribe with the Push API and receive notifications with Pola open, even when their tab is closed or the service worker is stopped. `registration.showNotification()` and `getNotifications()` work from pages and service workers, and `navigator.setAppBadge()` works inside a worker.

## Decisions

- Electron has no push service, so a new feature `src/features/web-push/` runs a Mozilla autopush client per profile in the main process (`net.WebSocket` with the profile session), decrypts RFC 8291 `aes128gcm` and legacy `aesgcm` messages and hands them to the site's service worker with `startWorkerForScope()` and `startTask()`. The service worker preload synthesizes `push`, `notificationclick`, `notificationclose` and `pushsubscriptionchange` events (not trusted events) and keeps the worker alive until every `waitUntil()` promise has settled.
- `PushManager` is replaced in the main frame of secure pages and in service workers (extension workers are skipped). Subscribing needs `userVisibleOnly: true` and the notification permission to be Allow; a page may trigger the prompt, a worker may not. Private profiles cannot subscribe. A different `applicationServerKey` on an existing subscription is refused like Chromium does.
- The push server comes from `POLA_PUSH_SERVER_URL` at launch (empty turns Web Push off), then the build-time value, then Mozilla only in unpackaged builds. A packaged build without a server answers `NotSupportedError`. A written confirmation from Mozilla, or a server of our own, is still needed before a release.
- Subscriptions and their keys are in `push.json` (mode 0600, never synced; private keys sealed with the keychain when available). A changed `uaid` means the server lost them and they are dropped. Pola contacts the server only once a subscription exists; the server sees IP address and timing, not content.
- Notifications use Electron `Notification` (subtitle with the site on macOS, the host in the body elsewhere, action buttons on macOS, replacement by `tag`). Icons are fetched with the profile session (1 MB, 3 s) on Windows and Linux. A click delivers `notificationclick`; `clients.openWindow()` and `focus()` are allowed only while that click is handled, and a click that opened nothing brings a tab of the site forward (`focusSiteTab`).
- Page-initiated `showNotification()` no longer becomes `new Notification()`: it goes through the same path as the worker. Notifications count on the badge of the site's tabs that are out of view (`countSiteNotification`), and `setAppBadge()` in a worker applies to them (`setSiteBadge`).
- `permissions` emits `permission.changed`; taking notifications back (Ask or Block) unsubscribes the origin and closes its notifications.
- A sandboxed preload cannot load shared chunks, so the worker preload imports `push-shim` and `channels` with `?copy` to get its own copy, and the channel names are split from the zod schemas.
- `app.setAppUserModelId()` is set so Windows can show and group notifications.
- The Tab badge switch added by the notifications feature broke `drm.spec.ts`, which clicked the first switch of the site settings; the test now picks the one in the Protected content section.

## Files

- `src/features/web-push/` (new: `shared/{contract,channels}.ts`, `main/{index,autopush,crypto,service,store,worker,display,icon,debug,platform}.ts`, `preload/{index,worker,push-shim,dispatch,copy.d}.ts`, tests)
- `src/features/notifications/main/index.ts` (`focusSiteTab`, `countSiteNotification`, `setSiteBadge`), `src/features/notifications/preload/notification-shim.ts` (page `showNotification` override removed)
- `src/features/permissions/main/index.ts` (`permission.changed`), `src/app/main/{features,bootstrap}.ts`, `src/app/preload/tab.ts`, `electron.vite.config.ts`, `eslint.config.mjs`
- `scripts/push-demo.mjs` (local test bench), `e2e/harness/{push-server,server}.ts`, `e2e/tests/web-push.spec.ts` (6 tests), `e2e/tests/drm.spec.ts`
- `docs/features.md`, `docs/architecture.md`, `docs/building.md`

## Verification

Client macOS: `tsc` node and web, `eslint .`, `vitest run` (182 files) and `electron-vite build` pass; the e2e suite passes except `cloud-sync.spec.ts` (needs a configured Google client). By hand with a signed build and `POLA_PUSH_SERVER_URL=wss://push.services.mozilla.com/`: Pushpad demo and `scripts/push-demo.mjs` (now, in 15 s, without data, same tag) deliver real notifications. An unsigned dev app is refused by macOS notifications. Still to check by hand: OneSignal, Firebase and two real sites, Windows and Linux.
