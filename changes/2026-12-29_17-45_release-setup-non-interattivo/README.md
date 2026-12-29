## Change

`release-setup` può girare da SSH: legge i token GitHub già presenti nell'ambiente prima di `release.env`, accetta i percorsi Apple e le conferme da variabili `POLA_SETUP_*` con `POLA_RELEASE_SETUP_NONINTERACTIVE=1`, e con `POLA_RELEASE_SETUP_NO_BROWSER=1` non apre il browser.

## Decisions

- Le variabili `POLA_SETUP_CERTIFICATE_PATH`, `POLA_SETUP_PROFILE_PATH`, `POLA_SETUP_APPLE_API_KEY_PATH`, `POLA_SETUP_APPLE_KEY_ID`, `POLA_SETUP_APPLE_ISSUER` sostituiscono i prompt; senza di esse resta interattivo.
- `GITHUB_TOKEN` passato nell'ambiente ha la precedenza su quello di `~/.config/pola/release.env`.

## Files

- `scripts/release-setup.mjs` (modified)
- `changes/2026-12-29_17-45_release-setup-non-interattivo/README.md` (created)
