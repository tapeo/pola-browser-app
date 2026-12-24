# Contributing to Pola

## Repository purpose

Pola is **source-available**, not OSI open source: the source is public so anyone can read it, verify what the browser does and build it for permitted purposes. Official signed builds are sold at [polabrowser.com](https://polabrowser.com). The source license is PolyForm Shield 1.0.0 (see `LICENSE`); it does not allow competing products.

## License of contributions

By submitting a pull request, patch or other contribution, you agree that:

- your contribution is licensed under PolyForm Shield 1.0.0; and
- you grant Matteo Ricupero a worldwide, perpetual, irrevocable, royalty-free, sublicensable license to use, reproduce, modify, prepare derivative works of, distribute and otherwise exploit your contribution in source and binary form, including in the official commercial builds and in future releases under other license terms.

You confirm that you have the right to grant this license and that your contribution does not include code you cannot license this way. If you cannot grant it, open an issue instead of a pull request. There is no separate CLA form to sign.

## Folder rules

- Each feature lives in `src/features/<name>/`, with `main/`, `preload/`, `renderer/` and `shared/` inside only when needed.
- From outside, a feature is imported only through its public API: `@/features/<name>/main` or `@/features/<name>/renderer`. The shared contract is in `@/features/<name>/shared/...`.
- `renderer/` never imports `main/` or `preload/`, and the reverse holds too.
- The dependency graph between features is in `docs/architecture.md` and is enforced by ESLint (`eslint.config.mjs`). To add a dependency, update `docs/architecture.md` first, then the table in `eslint.config.mjs` and the `buildFeatures` function in `src/app/main/features.ts`.
- `src/shared/` imports no feature. `src/app/` composes the features and holds no domain logic.
- Commands are registered in the feature that owns them, with an id, a zod schema and a handler; the renderer invokes them with `window.pola.invoke(id, args)`.
- Unit tests sit next to the code (`*.test.ts`); Playwright tests are in `e2e/tests/`, with the harness in `e2e/harness/`. A test that starts Electron without `launchApp` must pass the app to `deferEvaluate`, or evaluated code can corrupt URLs in the main process.

## Commits

Conventional Commits: `type(scope): subject` in lowercase, with no trailing period. One logical change per commit. No AI attribution lines.
