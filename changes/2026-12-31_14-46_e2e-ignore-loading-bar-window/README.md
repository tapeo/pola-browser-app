## Change

The E2E tests that count `BrowserWindow` instances included the hidden `Pola loading bar` child window, so `features.spec` and `profiles.spec` failed on their window assertions while the code was correct.

## Decisions

- `browserWindowUrls(app)` in `e2e/harness/app.ts` returns the URLs of all windows except the one titled `Pola loading bar`, passed as an argument to `evaluate`.
- Filter only by that title, never by `about:blank` or visibility, so unexpected popups still fail the counts.
- Used in `features.spec.ts` (popup window counts), `profiles.spec.ts` (changing a tab's profile) and `site-profiles.spec.ts` (`browserWindowCount`); expected values unchanged.

## Files

- `e2e/harness/app.ts` (modified)
- `e2e/tests/features.spec.ts` (modified)
- `e2e/tests/profiles.spec.ts` (modified)
- `e2e/tests/site-profiles.spec.ts` (modified)

## Verification

On the Mac via `ssh client`, after `corami sync flush`: `pnpm build`, `pnpm typecheck`, `pnpm lint` passed; both tests with `--repeat-each=3` passed (6/6); `features.spec.ts` (24), `profiles.spec.ts` (10) and `site-profiles.spec.ts` (7) passed.
