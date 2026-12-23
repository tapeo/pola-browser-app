## Change

`pnpm app install` signs the local DMG with the Developer ID Application certificate in the login keychain when there is exactly one, instead of always ad-hoc. The `Pola Safe Storage` keychain item keeps a stable signature, so macOS stops asking for the keychain password on every reinstall.

## Cause

`scripts/dist.mjs` signed ad-hoc unless `POLA_SIGN_IDENTITY` was set, and a new ad-hoc signature invalidates the keychain item's access.

## Decisions

- `POLA_SIGN_IDENTITY` wins when set. The value `-` forces an ad-hoc signature.
- Without the variable: one Developer ID certificate is used; several or none fall back to ad-hoc with a warning. Several names the variable to pick one.
- electron-builder receives the identity without the `Developer ID Application:` prefix, since it rejects it.

## Files

- `scripts/dist.mjs`, `scripts/dist.d.mts` (modified)
- `scripts/dist.test.ts` (modified: identity resolution cases)
- `docs/building.md` (modified)

## Verification

On the client (macOS): `scripts/dist.test.ts` passes, 10 of 10 tests.
