## Change

The New tab shortcut (⌘T / Ctrl+T) works in every browser window. In a second window it used to open an invisible panel, or needed two presses.

## Cause

The New tab panel is one `WebContentsView` shared by all windows and moved to the window that asks for it.

- Its page stayed subscribed to the view state of the window where it was created. Moved elsewhere, it received `newTab.open = false` and drew nothing, and it missed the `new-tab-focus` event.
- `tabs.new` looked at "open anywhere", so the first press in another window only closed the panel in the old one.
- A layout refresh runs for every window; the pass of a window that did not own the panel hid it.
- `window.before-close` expected a `nextWindow` that nobody sends, so the panel stayed tied to the closed window.

## Decisions

- `attachView` updates the owner of a registered renderer page when its view changes window. This covers every shared overlay that uses it, not only this panel.
- The view broadcast resolves the window of each page at every send, and skips identical states per page instead of per window.
- The panel counts as open only in the window that shows it. Opening it in another window moves it there.
- When its window closes, the panel is detached and kept for the next open.

## Files

- `src/features/shell/main/index.ts`, `src/app/main/bootstrap.ts`, `src/features/navigation/main/index.ts` (modified)
- `e2e/tests/windows.spec.ts` (modified: three tests, all failing on the previous code)
- `docs/architecture.md` (modified)

## Verification

On the client (macOS): typecheck, lint, full unit suite (173 files, 1085 tests) and the full e2e suite pass. `cloud-sync.spec.ts` needs a build with `POLA_GOOGLE_CLIENT_ID` set; without it the sign-in button is disabled and its first test fails.
