## Change

Eliminate le cause del freeze e delle voci doppie quando si seleziona il tema System: il materiale nativo delle finestre non viene più cambiato a runtime, i file utente con id riservato non collidono più con i built-in e `view-ready` non sovrascrive più lo stato globale di broadcast.

## Decisions

- **Materiale finestra**: shell crea main, settings e downloads sempre con `vibrancy: 'sidebar'` e sfondo trasparente; mai `setVibrancy` o `setBackgroundColor` dopo la creazione. I temi con `vibrancy: false` restano opachi dipingendo `chrome-bg` in CSS (derivato da `window-bg` se mancante). Rimossi `setWindowMaterial`, `getThemeMaterial`, `onThemeMaterialChange` e il listener materiale; `resolveTheme` continua a calcolare `material` e l'avviso.
- **Id duplicati**: in `rescan()`, un file utente il cui id coincide con `system` o un built-in riceve id `file:<fileName>` (helper `uniqueUserThemeId` in `files.ts`), quindi appare come errore utente separato con Edit e non produce chiavi React duplicate. `ThemeSlotList` usa comunque `key={source}:{id}`.
- **Broadcast**: `nido:view-ready` invia solo la snapshot al mittente e non aggiorna più `lastBroadcast`; un broadcast in attesa non viene più saltato per tutte le finestre.
- **Docs/README**: aggiornati vibrancy e flusso materiale (shell non dipende più da `app/main` per il materiale).

## Files

- `src/features/shell/main/index.ts` (modified)
- `src/features/themes/main/index.ts` (modified)
- `src/features/themes/main/files.ts` (modified)
- `src/features/themes/main/files.test.ts` (modified)
- `src/features/themes/renderer/ThemeSlotList.tsx` (modified)
- `src/app/main/index.ts` (modified)
- `src/app/main/features.ts` (modified)
- `docs/themes.md` (modified)
- `docs/architecture.md` (modified)
- `README.md` (modified)
- `changes/2026-12-17_15-26_tema-sistema-freeze-doppioni/README.md` (created)

## Verification

`pnpm typecheck`, `pnpm lint`, `pnpm test` (45 file, 287 test passati), `pnpm build` puliti. Non verificato su app reale: Electron non parte su questa macchina Linux (manca libgtk-3).

Commit proposto: `fix(themes): avoid resetting window material and duplicate system theme rows`
