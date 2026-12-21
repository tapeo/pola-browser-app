## Change

`pnpm dev` ora carica `~/.config/pola/google.env` prima di avviare `electron-vite dev`, così l'app di sviluppo riceve `POLA_GOOGLE_CLIENT_ID` e `POLA_GOOGLE_CLIENT_SECRET` e la sincronizzazione Google è disponibile senza esportarli nella shell.

## Decisions

- Le variabili sono inlinate da `electron.vite.config.ts` a build-time: vanno presenti nell'ambiente prima che `electron-vite dev` parta.
- `process.loadEnvFile` non sovrascrive le variabili già presenti nell'ambiente; se `google.env` manca, il dev parte come prima.
- `pnpm build` non carica il file: per una build locale con il sync servono ancora le variabili esportate nella shell. `pnpm release` continua a caricare `release.env` e `google.env`.

## Files

- `scripts/dev.mjs` (created)
- `scripts/dev.d.mts`, `scripts/dev.test.ts` (created)
- `package.json`, `docs/building.md` (modified)
