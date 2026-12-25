## Change

The `Release` workflow starts only by hand: pushing new release notes no longer leaves a run waiting for approval.

## Decisions

- releases go out with `pnpm release --local`, so the automatic run was never used
- the workflow stays as a manual alternative, with the same approval on the `release` environment

## Files

- `.github/workflows/release.yml`, `docs/building.md` (modified)
