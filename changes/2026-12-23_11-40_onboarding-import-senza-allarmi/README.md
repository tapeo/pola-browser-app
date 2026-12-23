## Change

The import step of the welcome setup and Settings › Import no longer show red messages when they open: a browser that is not there or an access still to grant is a normal outcome, not an error. Both screens now use the same rows.

## Decisions

- Red (`has-error`) appears only when an import started by the user fails. Outcomes of the automatic scan always use the secondary text color.
- One row per browser: each import feature exports its `<Browser>ImportRow`, built on `src/shared/renderer/import/ImportRow.tsx`; `importRowState` decides its state. The old `<Browser>ImportGroup` components are gone, do not add a second UI for Settings.
- `BrowserImportRows` (feature `onboarding`) is the only list of browsers, with their order and platform limits.
- `recheckMissing` is the only difference between the screens: Settings shows Check again on a browser that was not found, the setup does not.
- Access denied: a one-line request with Open System Settings, then the full instructions with Check again once System Settings was opened.
- After an import the row shows Imported with no button; reopening the section or changing profile makes it available again.
- The `use<Browser>Import` hooks still share most of their code; not touched here.

## Files

- `src/shared/renderer/import/ImportRow.tsx`, `importRowState.ts`, `importRowState.test.ts` (created)
- `src/features/{zen,arc,chrome,safari}-import/renderer/*ImportRow.tsx` (created), `*ImportGroup.tsx` (deleted), `index.ts` (modified)
- `src/features/onboarding/renderer/BrowserImportRows.tsx` (created), `ImportStep.tsx`, `index.ts`, `onboarding.css` (modified), `ArcImportRow.tsx`, `ChromeImportRow.tsx` (deleted)
- `src/app/renderer/settings/ImportSection.tsx`, `src/shared/renderer/ui/ui.css` (modified)
- `src/shared/common/i18n/catalog-common.ts`, `catalog-imports.ts` (modified)
- `docs/architecture.md`, `e2e/tests/onboarding.spec.ts` (modified)

## Verification

- Client: typecheck, lint and the full unit suite (1070 tests) pass.
- E2E on client, after `npm run build`: `onboarding.spec.ts` passes 9 of 9. Earlier failures came from a stale build in `out/` and from `TabManager not initialized` after the multi-window commit `aa76d33`; the TabManager fix is in the working tree (`runtime.ts`, `bootstrap.ts`, `view.ts`), not in this change. Always rebuild before e2e.
