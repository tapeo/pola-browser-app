## Change

Site settings dialog refinements after design review: exact host title, grouped permission rows, shorter Ask label with explanation and token focus ring on selects.

## Decisions

- The dialog title uses `urlHost` (host including `www` and port), matching the origin-scoped permissions; DRM keeps its registrable-domain preference.
- Rows of one section share a bordered card with internal dividers instead of separate bordered cards; sections after the first get a top separator and extra padding.
- The third permission choice is labelled `Ask`; the section note explains that Pola asks every time unless the user chooses Allow or Block.
- `.ui-popup-select:focus-visible` uses the `--focus-ring` token like buttons and text fields.

## Files

- `src/shared/common/url.ts`, `url.test.ts` (modified)
- `src/shared/renderer/ui/ui.css` (modified)
- `src/shared/common/i18n/catalog-permissions.ts` (modified)
- `src/features/permissions/main/index.ts` (modified)
- `src/features/site-settings/main/index.ts`, `renderer/SiteSettingsModal.tsx`, `renderer/site-settings.css` (modified)
- `docs/features.md` (modified)

## Verification

- Client: `npm run typecheck`, `npm run lint`, `npm test`, `npx electron-vite build`, Playwright `drm.spec.ts` + `permissions.spec.ts` (4 passed).
