## Change

`pnpm dist` firma la build locale con l'identità Developer ID quando è nel portachiavi del Mac, invece della sola firma ad-hoc: la firma ad-hoc cambia hash a ogni rebuild e macOS ripete il prompt del portachiavi per `Pola Safe Storage` a ogni apertura.

## Decisions

- `scripts/dist.mjs` legge `security find-identity -v -p codesigning` e passa `-c.mac.identity=Example Developer (TEAMID0000)` solo se l'output contiene `Developer ID Application: Example Developer (TEAMID0000)`; su non-macOS o senza identità tace e lascia la firma ad-hoc di `electron-builder.yml`.
- Restano fuori hardening, entitlements di release, provisioning profile e notarizzazione: sono solo di `scripts/release.mjs`.
- La firma Developer ID richiede il portachiavi login sbloccato: via SSH `security show-keychain-info` risponde `User interaction is not allowed` e codesign fallisce con `errSecInternalComponent`.

## Files

- `scripts/dist.mjs` (created)
- `package.json` (modified)
- `README.md` (modified)
- `docs/release.md` (modified)
- `changes/2026-12-18_13-55_dist-firma-developer-id/README.md` (created)

## Verification

- `pnpm lint` sul Mac, incluso `eslint scripts/dist.mjs`.
- `pnpm dist` sul Mac con portachiavi bloccato: lo script rileva l'identità e passa a electron-builder `identityName=Developer ID Application: Example Developer (TEAMID0000)`, poi codesign fallisce per portachiavi bloccato. Build ad-hoc e `pnpm install:app` ripristinati per lasciare `/Applications/Pola.app` funzionante.
