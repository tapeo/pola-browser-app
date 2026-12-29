## Change

`release-setup` legge il provisioning profile direttamente dall'XML restituito da `security cms -D`, senza convertirlo in JSON con `plutil` (che falliva sui campi data).

## Decisions

- Niente `plutil -convert json` per i profili: estrarre `TeamIdentifier` e `DeveloperCertificates` dall'XML e normalizzare il base64.

## Files

- `scripts/release-setup.mjs`, `scripts/release-setup.d.mts`, `scripts/release-setup.test.ts` (modified)
