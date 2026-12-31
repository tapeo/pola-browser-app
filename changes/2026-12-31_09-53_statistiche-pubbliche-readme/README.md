## Change

Updated the README claim about analytics to match the public statistics page on the site, and documented the update check count in the architecture notes.

## Decisions

- The app code is unchanged: Node's `fetch` sends user agent `node` with `Accept: application/json`, which the site counts; no IDs, events or dedicated user agent in the app.
- README says "No browsing data sent to Pola, active installations counted without IDs" with a link to polabrowser.com/public-statistics.
- If the updater moves to Electron's `net.fetch`, the user agent changes and the site count drops to zero silently: the filter checks `node` and `Accept: application/json`.
- This commit lands on `main` only, because the GitHub README shows `main`; `development` still carries two unreleased commits (`2b9ec0f5`, `0d4d28b6`).

## Files

- `README.md` (modified)
- `docs/architecture.md` (modified)
