## Change

The theme guide no longer says that built-in themes never change the layout. Glass sets `layout.sidebar-order` and moves the Essentials above the address field, so the sentence was false.

## Decisions

- New wording: "Layout applies globally. Any theme can set it, built-in themes included: Glass moves the Essentials above the address field."
- `docs/design.md` was edited by hand to match the template instead of regenerated with `POLA_WRITE_THEME_GUIDE=1`; `guide.test.ts` ("keeps docs/design.md in sync") confirms the two agree.

## Files

- `src/features/themes/main/guide-template.md`, `docs/design.md` (modified)

## Verification

- Client: `vitest run src/features/themes/main/guide.test.ts`, 6 tests pass.
