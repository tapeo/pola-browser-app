## Change

Tabs show an unread badge on the favicon (sidebar rows and Essentials tiles) and web notifications work end to end: the permission is requested correctly, notifications count on the tab and a click brings the tab forward.

## Decisions

- New feature `src/features/notifications/` (depends on `tabs`, `shell`, `permissions`). Tabs are followed with `tab.view-created` like `media`; the state is exposed as `ViewState.tabBadges`, so `TabManager` is untouched and nothing is stored (only the per-site switch is, in the `notifications` slice, in memory for private profiles).
- Badge sources, in order: `navigator.setAppBadge(n)`, a count in the title, `setAppBadge()` (dot), notifications received out of view (only for sites using none of the others). The first title of a page never counts and a vanished title count is kept 2 s. `Inbox (n) -` counts on `mail.google.com` only. Navigation, reload, crash and unload reset everything; a visible tab keeps its badge, notifications clear when the tab is shown in a focused window.
- `setAppBadge`/`clearAppBadge` are replaced in the main frame only and are not forwarded to Electron. Messages are validated with zod; notifications are trusted only when the stored permission for the sender's origin is Allow.
- Electron answers `denied` for "ask", so the shim reports `default` (also for `permissions.query`) until the site receives a refusal, and `Notification.requestPermission()` opens the prompt only with user activation. `registration.showNotification()` from a page becomes `new Notification()` without `actions`; `getNotifications()` returns an empty list. Service worker notifications are out of scope (Electron does not support them).
- Clicking a notification focuses the window already showing the tab, or runs `tabs.activate` in the window that owns it.
- UI: `TabCountBadge` (`--tab-badge-size`, `--tab-badge-text-size` tokens, `button-primary` colors) sits outside `.tab-favicon` so it does not dim with inactive tabs; with a badge `TabIcon` uses `record.favicon` instead of `liveFavicon` so a count drawn by the site is not doubled. In Essentials the audio button moves to the top left and the badge takes the top right. `sameTabRow` compares the badge.

## Files

- `src/features/notifications/` (new: `shared/contract.ts`, `main/{index,badge-state,title-count}.ts`, `preload/{index,shim,notification-shim}.ts`, tests)
- `src/features/permissions/main/index.ts` (`storedNotificationDecision`), `src/features/tabs/main/manager.ts` (`getDockedTabIdForWindow`)
- `src/app/main/features.ts`, `src/app/preload/tab.ts`, `eslint.config.mjs`, `src/shared/common/types.ts`, `i18n/catalog-notifications.ts`, `i18n/messages.ts`
- `src/features/spaces/renderer/{TabBadges,TabIcon,TabRow,EssentialsGrid}.tsx`, `src/app/renderer/sidebar/sidebar.css`
- `src/features/themes/main/token-registry.ts`, `src/shared/renderer/ui/tokens.generated.css`, `docs/themes.md`, `docs/design.md`
- `e2e/tests/notifications.spec.ts` (new), `docs/features.md`, `docs/architecture.md`

## Verification

Client macOS: `tsc` node + web, `eslint src`, `vitest run`, `electron-vite build` and `playwright notifications.spec.ts` (4 tests) pass. Still to check by hand on macOS, Windows and Linux: a real notification and its click, a muted tab, `99+` in the built-in themes, Google sign-in (sensitive to patched APIs).
