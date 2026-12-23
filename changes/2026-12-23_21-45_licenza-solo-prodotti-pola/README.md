## Change

Packaged builds now accept only license keys sold by Pola. The activation answer from Dodo must carry Pola's `business_id` and one of the two Pola `product_id`s (Lifetime, Annual); any other key is refused and the instance it just created is released. Packaged builds always use the live server and ignore `POLA_LICENSE_SERVER`.

## Decisions

- **Why**: the Dodo license endpoints are shared by every seller, so before this a valid key from any other product would unlock Pola, and a key from a test account could be used with `POLA_LICENSE_SERVER=test`.
- **Ids are public, not secrets**: they sit in `src/features/license/shared/constants.ts`. They are checked only on the live server, because test mode has different ids.
- **Product id field**: the activation answer carries `business_id` and `product.product_id`. `dodo.ts` reads `product.product_id` first, then falls back to `product_id` and `product.id`, and exposes `businessId`.
- **Foreign key**: `activate()` calls `/licenses/deactivate` for the new instance (errors ignored) and throws the new `wrong_product` error, so the other customer does not lose an activation. Nothing is saved.
- **Existing activations**: `validate` is not checked against the ids, so activations stored before this change (empty `productId`) keep working.
- **Server choice**: `serverForBuild()` returns `live` whenever `app.isPackaged`; the override and the E2E default only apply to unpackaged runs.

## Files

- `src/features/license/shared/constants.ts`, `src/features/license/main/dodo.ts`, `engine.ts` (modified)
- `src/features/license/main/dodo.test.ts`, `engine.test.ts` (modified)
- `src/shared/common/i18n/catalog-services.ts` (modified)
- `docs/architecture.md` (modified)

## Verification

- Client: `tsc` node + web, `eslint` on license and i18n, full `vitest run` (182 files, 1179 tests).
- Not run: Playwright, a real activation against Dodo live (a Pola key and a foreign key).
- Not done: the app release (waiting for the owner's OK).
