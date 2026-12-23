## Change

`pnpm build` failed on Windows: `check-preloads.mjs` turned its own URL into a path with `.pathname`.

## Decisions

- Use `fileURLToPath` in scripts that run on every system: `.pathname` gives `/D:/...` on Windows and keeps `%20` for spaces.

## Files

- `scripts/check-preloads.mjs` (modified)
