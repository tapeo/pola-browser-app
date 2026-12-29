## Change

`release-setup` scandiva due volte `Developer ID Application:` nell'identità, perché il nome del certificato Apple la contiene già; ora usa il nome così com'è.

## Decisions

- `MAC_SIGN_IDENTITY` è il `CN` del certificato quando inizia con `Developer ID Application:`, altrimenti viene composto dal nome e dal team.

## Files

- `scripts/release-setup.mjs`, `scripts/release-setup.d.mts` (modified/created)
- `scripts/release-setup.test.ts` (created)
