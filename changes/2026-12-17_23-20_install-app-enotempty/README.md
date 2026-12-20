## Change

`pnpm install:app` no longer fails with `ENOTEMPTY` when deleting the previous bundle in `/Applications/Pola.app`.

## Decisions

- `fs.rmSync` can stop with `ENOTEMPTY` while another process (Spotlight, LaunchServices, Finder) is still touching the bundle, even with `force: true`.
- The old bundle is first renamed to `Pola.app.old-<pid>` in `/Applications`, then deleted best-effort with retries (`maxRetries: 5`, `retryDelay: 200`). If the cleanup still fails, the install continues and prints the leftover path instead of aborting.
- `ditto` then writes the new bundle to the original `/Applications/Pola.app` path as before.

## Files

- `scripts/install-app.mjs` (modified)

## Verification

- `node --check scripts/install-app.mjs`. Not run on `/Applications` from this machine (Linux); to verify on the Mac: `pnpm dist && pnpm install:app`.
