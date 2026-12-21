## Change

Track D Windows: updater con manifest `minWindows` e installer NSIS verificato Authenticode, packaging NSIS con registrazione Default Apps, script di firma/VMP cross-platform e documentazione di build.

## Decisions

- Manifest updater: `minWindows` alternativo/aggiuntivo a `minMacOS`; `requiredMinOs()` e `isMinOsCompatible(manifest, systemVersion, platform)`. Feed di default Windows `DEFAULT_WINDOWS_FEED_URL = https://polabrowser.com/updates/v1/win-x64/latest.json`.
- `updater/main/nsis.ts`: `verifyAuthenticodeSignature()` via PowerShell `Get-AuthenticodeSignature` (target in `POLA_VERIFY_TARGET`), `createNsisInstaller()` verifica firma `Valid` e thumbprint uguale a `process.execPath`, poi avvia `Pola-Setup.exe /S --updated --force-run` detached e chiude l'app.
- `UpdaterPlatformDriver` esteso; Windows `isSupported: true`, staging `.exe`; macOS invariato; Linux non supportato.
- `electron-builder.yml`: `extraResources` webauthn solo sotto `mac:`; aggiunti `win` (NSIS x64, asInvoker, SHA-256 + RFC 3161 DigiCert) e `nsis` (oneClick false, perMachine false, `resources/installer.nsh`); hook `afterPack: scripts/vmp-sign.mjs` e `afterSign: scripts/vmp-sign-win.mjs`.
- Ordine firme: fuses in `afterPack` su macOS e Windows; VMP macOS in `afterPack` prima di codesign; VMP Windows in `afterSign` dopo resedit/Authenticode e prima di NSIS. `verifica` con `scripts/dist.mjs` (`--mac`/`--win`, Azure Trusted Signing o PFX/SignTool, fallback unsigned locale) e `update-manifest.mjs --artifact <file>` (con `--zip` alias).
- `resources/installer.nsh`: registra `PolaHTML`, `StartMenuInternet\Pola` con `Capabilities` (http/https/.htm/.html) e `RegisteredApplications` in `SHCTX`; pulizia in `customUnInstall` solo se non aggiornamento.
- Nota: il working tree contiene anche modifiche concorrenti non correlate (`new-space-folder-modal`: sidebar.css e spaces) che fanno fallire `no-raw-px.test.ts` in `pnpm test`; non fanno parte di questa Track e non vanno incluse nel commit.

## Files

- `electron-builder.yml`, `resources/installer.nsh` (modified/created)
- `scripts/{dist.mjs,dist.d.mts,dist.test.ts,update-manifest.mjs,update-manifest.test.ts,vmp-sign.mjs,vmp-sign.d.mts,vmp-sign.test.ts,vmp-sign-win.mjs,vmp-sign-win.d.mts}` (created/modified)
- `src/features/updater/**` (modified/created), `src/shared/common/types.ts` (modified)
- `docs/building.md` (modified)

## Verification

`pnpm typecheck`, `pnpm lint`, `pnpm build`, `vitest run src/features/updater/ scripts/` (11 file, 61 test) puliti sul Mac. `pnpm test` completo 135/136 file per il solo `no-raw-px.test.ts` dovuto a modifiche concorrenti in `sidebar.css`.
