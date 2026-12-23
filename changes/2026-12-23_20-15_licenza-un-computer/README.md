## Change

Each license key now works on one computer at a time. The app keeps the Dodo activation when a license is revoked, so entering the same key again on the same computer reuses it instead of asking for a second activation, and the copy says plainly that a key covers one computer.

## Decisions

- The limit itself is the Dodo entitlement setting (Activations limit = 1), not app code. The app only has to behave well under it.
- A revoked license keeps `instanceId`, email and product id; deactivating on purpose still clears everything. `activate()` validates the kept instance with the entered key first and falls back to a new `/licenses/activate` if it is not valid or the check fails.
- The limit-reached error no longer says "Macs": it names another computer or an earlier installation, points to Settings › License and gives the support address.
- The EULA grants one computer at a time, or more if stated at purchase, so earlier unlimited purchases keep their rights, and forbids using a key on more computers at once.

## Files

- `src/features/license/main/store.ts`, `engine.ts`, `dodo.ts`, `engine.test.ts` (modified)
- `src/features/license/renderer/LicenseSection.tsx`, `src/shared/common/i18n/catalog-services.ts` (modified)
- `EULA.md`, `docs/architecture.md` (modified)

## Verification

- Client: `vitest run` on license and i18n (6 files, 41 tests), `tsc` node + web, `eslint` on license and i18n.
- Not run: the full test suite, Playwright, a real activation against Dodo with the limit at 1.
- Not done: the Dodo limit and Activation message, the website release (pola-web changes are separate), the app release.
