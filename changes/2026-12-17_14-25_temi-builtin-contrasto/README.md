# Miglioramento contrasto e palette dei temi built-in

## Change

Aggiornati i built-in più vecchi con le funzionalità arrivate dopo: Classic blue e Graphite passano al livello di contrasto `full` con palette profili completa, Snapshot completa gli 8 profili mantenendo il blu `#0095f6` e il livello `standard`, Dusk riceve un ritocco a `label-3`/`placeholder`/`focus-ring`; corretto `modesFor` nel test di contrasto perché segua `supportsSlot`.

## Decisions

- **contrast.test.ts**: `modesFor` usa `supportsSlot` (testa anche eventuali varianti di temi fissi); `graphite` e `classic-blue` passano a `full`; `dusk` resta `standard`; il livello `standard` aggiunge la regola `profile-*` ≥3:1 sulle superfici (i profili non definiti continuano a essere saltati, quindi Dusk passa).
- **Classic blue** (resta solo light, niente variante dark): `label-3` e `placeholder` `#808080` (da `#999999`), `focus-ring #3b5998cc`, `selection-text #ffffff` esplicito, 8 profili sobri: red `#b5302a`, orange `#b8560c`, yellow `#8f6c00`, green `#3a7a30`, teal `#2b7d86`, blue `#3b5998`, purple `#7b4fa0`, pink `#b8436e`. CSS, metriche e banda blu invariati; nessun CSS su Downloads/New tab/essentials.
- **Graphite**: variante light con `label-3`/`placeholder #1c1c1e80`, `focus-ring #5b6470cc`, profili red `#b3423a`, orange `#a8611f`, yellow `#8a6d12`, green `#4a7a45`, teal `#3a7680`, blue `#3f6aa8`, purple `#7a5a9e`, pink `#a84a6c`; variante dark con `label-3`/`placeholder #f2f2f266`, `focus-ring #98989dcc`, profili red `#ff6961`, orange `#ffb340`, yellow `#ffd426`, green `#4cd964`, teal `#70d7ff`, blue `#409cff`, purple `#da8fff`, pink `#ff6482`. `label-2` invariati (a occhio verificare gerarchia con `label-3` in light). Niente scrollbar/panel-shadow espliciti.
- **Snapshot** (resta `standard`: il bianco su `#0095f6` è 3.17, cambiare il blu snaturerebbe il tema): primo livello `profile-red #ed4956`; variante light `profile-orange #e86a0c`, yellow `#a87a00`, green `#2f9e44`, teal `#0f8f9a`, blue `#4f5bd5`; variante dark yellow `#feda75`, green `#58c322`, teal `#2ec4c4`, blue `#7b85f0`; restano top-level orange `#fa7e1e`, pink `#d62976`, purple `#962fbf`. CSS gradiente, metriche, ombre invariati; anello stories rinviato (richiede hook stabile per essentials).
- **Dusk**: resta solo dark e `standard`; `colors` con `label-3`/`placeholder #f4e9df66` e `focus-ring #ff7a33b3`. Problema aperto: `profile-orange` è anche il colore dei crash/essentials in crash, quindi con l'accento arancione va risolto con i futuri token semantici (`danger`/`success`/`warning`), non cambiando la palette profilo.
- **Non toccati**: Paper, Fjord, High contrast, System; nessun CSS built-in su classi interne o `data-theme-id`; nessuna metrica cambiata (nessun effetto su essentials/Downloads/New tab).
- **Docs**: `docs/themes.md` spiega i tre livelli di contrasto (`standard`, `full`, `strict`), che `label-3` ≥3:1 rende leggibili gli anelli delle essentials e che Graphite e Classic blue rispettano i target completi.
- **Test**: `builtins.test.ts` verifica i nuovi valori (Classic blue label-3/focus-ring/profili; Graphite profili in chiaro e scuro; Snapshot 8 profili con orange diverso tra le modalità e blue diverso dall'accento; Dusk label-3/focus-ring).

## Files

- `src/features/themes/main/contrast.test.ts` (modified)
- `src/features/themes/main/builtin/classic-blue.ts` (modified)
- `src/features/themes/main/builtin/graphite.ts` (modified)
- `src/features/themes/main/builtin/dusk.ts` (modified)
- `src/features/themes/main/builtin/snapshot.ts` (modified)
- `src/features/themes/main/builtins.test.ts` (modified)
- `docs/themes.md` (modified)

## Verification

- Sul Mac: `pnpm exec vitest run src/features/themes` (66 passati, 10 file; contrast.test 4), `tsc -p tsconfig.node.json` e `tsconfig.web.json` senza errori, ESLint sui file toccati pulito, `node scripts/check-tokens.mjs` pulito, `pnpm build` riuscito, `playwright test -c e2e/playwright.config.ts e2e/tests/themes.spec.ts` (1 passato).
- Controllo visivo consigliato sul Mac: Graphite light/dark, Classic blue, Snapshot light/dark, Dusk; essentials scaricata/caricata/attiva/in crash; finestra Downloads e new tab.
- Proposta di commit: `feat(themes): raise built-in contrast tiers and complete profiles` (non committato).
