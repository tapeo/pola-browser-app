## Change

A tab restored at startup no longer stays loading forever, and first requests no longer go out without `sec-ch-ua`.

## Decisions

- the temporary `onBeforeSendHeaders` listener is gone: removing it while a navigation started could leave the request unsent (60 of 60 forced pages stuck, 0 without it); Electron's internal mechanism is not proven
- tabs and the side panel make their first load once the profile identity is ready, about 150 ms later at startup; window and sidebar do not wait
- while that load is pending, `openUrl` only updates the record, so the new address wins over the restored one
- the Web Push badge test was wrong, not the app: a test window never has the focus, so the first notification counts too

## Files

- `src/features/profiles/main/index.ts`, `src/features/tabs/main/manager.ts`, `src/features/side-panel/main/index.ts`, `docs/compatibility.md` (modified)
- `src/features/profiles/main/index.test.ts` (created)
- `e2e/tests/identity.spec.ts`, `e2e/tests/web-push.spec.ts` (modified)
