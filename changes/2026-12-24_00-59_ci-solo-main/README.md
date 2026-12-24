## Change

CI runs only on pushes to `main`: pushing `main` and `development` together ran it twice on the same commit.

## Decisions

- No CI on other branches or on pull requests: run `pnpm typecheck`, `pnpm lint` and `pnpm test` before merging into `main`.

## Files

- `.github/workflows/ci.yml`, `docs/building.md` (modified)
