## Change

`postinstall` now downloads the castLabs Electron binary, so fresh installs can run `electron-vite dev`/`preview` without failing with `Error: Electron uninstall`.

## Decisions

- The castLabs `electron` package has no install script: its `index.js` downloads the binary lazily on first `require('electron')`, but `electron-vite` resolves the module path and reads `node_modules/electron/path.txt` directly, so it never triggers the download.
- Running `node node_modules/electron/install.js` in `postinstall` writes `path.txt` and `dist/` once; subsequent runs exit immediately (`isInstalled()`).
- If `path.txt` is missing on an existing checkout, run `node node_modules/electron/install.js` (or `pnpm exec electron --version`) once before `pnpm run start`.

## Files

- `package.json` (modified)
