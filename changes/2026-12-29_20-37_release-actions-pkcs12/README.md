## Change

The GitHub release workflow can publish the draft, and `release-setup` exports the signing certificate in a PKCS#12 format macOS can import.

## Decisions

- `publish` passes `requiresWrite: false` to `assertCanPublish`: the Actions token has `Contents: write` but its `repository.permissions.push` is not reliable; job-level permissions still allow the upload and publish.
- `signManifest` no longer passes the inline PEM via `--key`: `update-manifest.mjs sign` reads `POLA_UPDATE_SIGNING_KEY` from the environment, because a value starting with `-----BEGIN` is taken for another option.
- `exportPkcs12` always exports with `-keypbe PBE-SHA1-3DES -certpbe PBE-SHA1-3DES -macalg sha1`; do not restore the `-legacy` retry (OpenSSL 4 export succeeds, macOS import fails).
- Never rerun `release-setup` just to replace the certificate; the macOS workflow reads the updated secrets.

## Files

- `scripts/release-publish.mjs`, `scripts/release-setup.mjs`, `scripts/release.mjs` (modified)
- `scripts/release-github.test.ts` (modified)
- `scripts/release-publish.test.ts` (created)
- `scripts/release-publish.d.mts` (created)
- `changes/2026-12-29_20-37_release-actions-pkcs12/README.md` (created)
