## Change

English is the default language: all Italian UI copy, native menus, dialogs, errors, script output, e2e text and docs were replaced with English wording.

## Decisions

- US English throughout ("canceled", "color", "license"); no i18n framework or language setting added, strings stay inline.
- "Scarica tab" / "Tab scaricati" is "unload tab" / "unloaded tabs" (it is tabs.unload, not downloads); "Pulisci tab normali" is "clear unpinned tabs".
- Default profile and space name: `Personale` -> `Personal`. Stored data is not migrated; existing names persist.
- Command categories are logic keys: `Scorciatoie` -> `Shortcuts`, `Ricerca` -> `Find`, `Navigazione` -> `Navigation`; keep literals and comparisons in sync.
- Sentence case for UI labels and native menus; no em dashes in UI copy or docs.
- `<html lang="en">` in both renderer pages.
- `changes/*/README.md` older entries stay Italian (immutable).
- Chrome Web Store install button label not confirmed in English: docs and Settings say "the install button on the store page". Check on the Mac and restore "Add to Nido" if the store shows it.
- THIRD_PARTY_NOTICES.md intro/header edited to match scripts/generate-notices.mjs output; package rows untouched.
- README keeps the pnpm commands and the install:app entry from the concurrent pnpm and install-script changes, and the updated extension notes.

## Files

- `README.md`, `CONTRIBUTING.md`, `SECURITY.md`, `THIRD_PARTY_NOTICES.md`, `docs/architecture.md`, `docs/keybindings.md` (modified)
- `src/app/**`, `src/shared/**`, `src/features/**` (modified)
- `scripts/*.mjs` (modified)
- `e2e/harness/*.ts`, `e2e/screenshots.mjs`, `e2e/tests/*.spec.ts` (modified)

## Verification

Skipped at the user's request.
