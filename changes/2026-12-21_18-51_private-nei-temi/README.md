## Change

Ogni tema incluso dichiara ora il proprio token `private`, come accento, testi e sfondi. Niente più riserva legata a `profile-purple`: il colore della modalità privata cambia con il tema scelto, in chiaro e in scuro. Rimossa la regola automatica "se manca `private`, usa il viola del profilo" dal test dei contrasti, sostituita da un test che rende obbligatoria la dichiarazione in ogni modalità supportata da un tema incluso.

## Decisions

- `private` nel registro dei token resta con i default del tema di sistema: `#af52de` chiaro, `#da8fff` scuro. I temi utente che omettono il token ereditano questi valori, come per ogni altro token mancante.
- Valori nei temi inclusi:
  - Blueprint `#6a4bb0` / `#cdb2ff`
  - Dossier `#664584` / `#b39bcf`
  - Dusk `#cf9bd0` (solo scuro)
  - Fjord `#7f5b7d` / `#b48ead`
  - Gallery `#7048e8` / `#9775fa`
  - Graphite `#7a5a9e` / `#da8fff`
  - Haze `#6b4fbb` / `#c3a6ff`
  - High Contrast `#6e2db0` / `#d2a8ff`
  - Paper `#6e4787` (solo chiaro)
  - Plum `#1d9894` / `#45c9c4` (verde acqua; `#45c9c4` anche nella sidebar scura del tema chiaro)
  - Risograph `#6b4aa6` (solo chiaro)
  - Terminal Paper `#6b4c8a` / `#b095d0`
- Test contrasti: regola `private` sulle superfici in tutte le soglie (3:1, 4,5:1 in High contrast) e test dedicato che fallisce se un tema incluso non dichiara `private` in una modalità supportata. Rimossi `defaultColorVars` e il fallback su `private` nel test.
- Guida ai temi aggiornata (`docs/design.md` generato da `guide-template.md`, `docs/themes.md`) e `tokens.generated.css` rigenerato.

## Files

- `src/features/themes/main/builtin/{blueprint,dossier,dusk,fjord,gallery,graphite,haze,high-contrast,paper,plum,risograph,terminal-paper}.ts` (modified)
- `src/features/themes/main/token-registry.ts`, `contrast.test.ts`, `guide-template.md` (modified)
- `src/shared/renderer/ui/tokens.generated.css` (modified)
- `docs/design.md`, `docs/themes.md` (modified)

## Verification

- `npx vitest run src/features/themes/main/tokens.test.ts src/features/themes/main/contrast.test.ts src/features/themes/main/builtins.test.ts src/features/themes/main/guide.test.ts src/shared/common/i18n.test.ts`: 46 test passati.
- `pnpm typecheck`, `pnpm lint`: passati.
