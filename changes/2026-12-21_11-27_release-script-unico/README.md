## Change

`pnpm release` è l'unico comando per una release: sul Mac costruisce macOS e Windows, firma, notarizza, carica tutto su GitHub e pubblica. Sostituisce `release-local.sh` (fuori dal repo) e l'upload manuale con `curl`.

## Decisions

- Versione da `package.json`, build da `electron-builder.yml`, note da `release-notes/<versione>.md` (le righe `- ` finiscono anche nel manifest). Lo script non fa bump, commit o tag: il tag lo crea GitHub sul commit della release.
- Segreti e percorsi solo in `~/.config/pola/release.env` e `google.env` sul Mac: il repo è pubblico. Serve `GITHUB_TOKEN`; `gh` non serve.
- `latest.json` è unico per le due piattaforme: `artifact` (ZIP Mac), `dmg`, `windows`. Si carica per ultimo e deve essere firmato con la chiave del manifest già pubblicato.
- Windows dal Mac: `electronDist` punta allo zip win32 castLabs scaricato con `@electron/get`, perché `node_modules/electron/dist` è quello Mac.
- Fuse `EnableEmbeddedAsarIntegrityValidation` ora `true`: con `false` castLabs EVS rifiuta la firma VMP su Mac e Windows (`Binary signature denied`). Non cambiare `ELECTRON_FUSES` senza rifare una firma EVS.
- Dopo il packaging lo script cerca feed, chiave pubblica e client Google in `app.asar`: `out/` è condivisa e un'altra build in parallelo può sostituirla.
- codesign richiede il portachiavi login sbloccato: da SSH lo script si ferma prima di costruire.

## Files

- `scripts/release.mjs`, `scripts/release-{build,github,manifest}.mjs`, `scripts/release-{github,manifest}.d.mts`, `scripts/release-{github,manifest}.test.ts` (created)
- `scripts/vmp-sign.mjs`, `scripts/vmp-sign.test.ts`, `package.json`, `README.md`, `docs/building.md` (modified)

## Verification

Sul Mac: typecheck, lint, test; build Windows completa con firma VMP; firma VMP e avvio dell'app Mac ad-hoc; staple, Gatekeeper, DMG e ZIP provati sulla 1.0.4 già notarizzata; upload provato su un server GitHub finto. Non provati: firma Developer ID e notarizzazione dallo script, pubblicazione reale, avvio dell'installer su Windows.
