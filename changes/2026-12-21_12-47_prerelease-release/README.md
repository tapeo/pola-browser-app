## Change

`pnpm release` supporta le pre-release alfa: `--prerelease` pubblica senza marcare la release come latest stabile e confronta la versione con l'ultima release pubblicata, anche se pre-release.

## Decisions

- La versione precedente si legge dal feed Atom `https://github.com/tapeo/pola-browser-app/releases.atom` (include le pre-release) e dal `latest.json` scaricato dal tag trovato; niente più `releases/latest`, che ignora le pre-release.
- `--prerelease` imposta `prerelease: true` nel draft e al momento della pubblicazione; non invia `make_latest` e verifica solo che `latest.json` del tag sia scaricabile, senza aspettare i feed stabili.
- `prepareDraft`/`publishDraft` accettano il flag; i test coprono la creazione e la pubblicazione di una pre-release.
- Le release stabili mantengono il comportamento precedente (feed GitHub e polabrowser.com aggiornati).

## Files

- `scripts/release.mjs` (modified)
- `scripts/release-github.mjs`, `scripts/release-github.d.mts` (modified)
- `scripts/release-manifest.mjs` (modified)
- `scripts/release-github.test.ts`, `scripts/release-manifest.test.ts` (modified)
- `docs/building.md` (modified)

## Verification

`pnpm vitest run scripts/release-github.test.ts scripts/release-manifest.test.ts`: 9 test passati. `node --check` su `scripts/release*.mjs`.
