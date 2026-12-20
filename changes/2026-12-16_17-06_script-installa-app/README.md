## Change

Script `npm run install:app` per installare in `/Applications` la build locale `release/mac-arm64/Nido.app`.

## Decisions

- Lo script (`scripts/install-app.mjs`) installa solo da build già presente: se manca `release/mac-arm64/Nido.app` chiede di eseguire `npm run dist`.
- Chiude Nido se aperto (attende fino a 5 s), sostituisce `/Applications/Nido.app` con `ditto`, rimuove la quarantena e verifica la firma con `codesign`.
- Solo macOS; su permessi insufficienti indica di usare `sudo`.

## Files

- `scripts/install-app.mjs` (created)
- `package.json`, `README.md` (modified)
