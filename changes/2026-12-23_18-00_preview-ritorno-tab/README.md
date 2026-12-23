## Change

Returning to a tab that has a link preview shows the preview again and no longer freezes the app for a second or two.

## Decisions

- The freeze was an endless loop with the extension library: `applyActiveTab` announced the parent tab and then the preview through `selectTab`, and the library's `selectTab` callback re-ran `tabs.activate` on the parent, which announced both again, doubling each round. `onTabSelected` now runs under `withSuppressedTabSelection`, so Pola's own notifications never come back as extension requests (`chrome.tabs.update` still can activate a preview). `applyActiveTab` announces only the visible page, the preview when there is one.
- The preview stayed covered because `applyOverlayLayout` re-attached the overlay on every pass, which raised it above the preview, and the order was only fixed when the overlay had just become visible or its bounds changed. The overlay is attached once in `ensureOverlayView`, so the re-attach is gone and `refreshPreviewOrder` runs on every pass (`restack` returns early when the order is right). The order key is removed.

## Files

- `src/features/extensions/main/runtime.ts`, `src/features/tabs/main/manager.ts`, `src/features/link-preview/main/index.ts`
- `e2e/tests/link-preview.spec.ts` (new case: one activation after returning, base < overlay < preview, also when the tab is activated again), `docs/architecture.md`

## Verification

See the commit message.
