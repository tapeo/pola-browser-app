## Change

Passaggio da npm a pnpm: lockfile `pnpm-lock.yaml`, `packageManager` fissato a pnpm 12.11.2 e comandi della documentazione aggiornati.

## Decisions

- `pnpm-workspace.yaml` è la configurazione pnpm del progetto (pnpm 12): `allowBuilds.electron-winstaller: false` evita `ERR_PNPM_IGNORED_BUILDS` (serve solo sul packaging Windows), `minimumReleaseAgeExclude` per `lucide-react@1.93.0` l'ha aggiunto pnpm.
- `scripts/generate-notices.mjs` risolve i pacchetti transitivi con `createRequire` dalla cartella reale del genitore: in `node_modules` pnpm solo le dipendenze dirette stanno in cima.
- `electron` castLabs scarica il binario al primo uso (`index.js`), non a install; `electron-builder` rileva pnpm dal campo `packageManager` e ha il collector `pnpmNodeModulesCollector`.
- `package-lock.json` rimosso; non ricrearlo.

## Files

- `package.json` (modified)
- `pnpm-lock.yaml`, `pnpm-workspace.yaml` (created)
- `package-lock.json` (deleted)
- `scripts/generate-notices.mjs`, `scripts/install-app.mjs` (modified)
- `README.md` (modified)

## Verification

`pnpm install`, `pnpm notices` (stesso output di npm), `pnpm lint`, `pnpm typecheck`, `pnpm test` (19 test), `pnpm build`. Non eseguiti `pnpm e2e` e `pnpm dist`: richiedono macOS arm64.
