# Refactor temi in moduli e test di contrasto

## Change

Estratti i temi built-in in moduli dedicati (`src/features/themes/main/builtin/*.ts`), aggiunto il test WCAG di contrasto per tutti i built-in e ritoccato il `label-2` di Graphite in chiaro per superare la soglia 4.5:1.

## Decisions

- Un file per tema in `builtin/<id>.ts` che esporta solo `<ID>_RAW: Record<string, unknown>`; i CSS di Classic blue e Snapshot restano costanti private nei rispettivi moduli. `builtins.ts` assembla con `BUILTIN_SOURCES` nell'ordine `graphite, dusk, classic-blue, snapshot, high-contrast, paper, fjord` e `BUILTIN_THEME_IDS` in `tokens.ts` ha lo stesso ordine; un test verifica che coincidano.
- `contrast.test.ts`: calcolo WCAG con sRGB linearizzata e compositing alpha su superfici opache; tre livelli (`standard` per i 4 temi esistenti, `full` per Paper e Fjord, `strict` per High contrast), soglie per token/sfondo; nel livello standard i token mancanti si saltano, in full/strict sono errori; profili tutti e 8.
- Ritocco Graphite: solo nella variante `light` `colors['label-2'] = '#1c1c1ea6'` (contrasto su `#f2f2f2` da 3.70 a 5.07); in scuro resta il derivato `#f2f2f28c`. Metterlo nei `colors` di primo livello lo farebbe comparire anche in scuro.
- I valori di default di `tokens.css` non sono visti dal test: nei livelli full/strict ogni token testato deve essere definito dal tema.
- Attribuzione Nord (MIT) solo in `docs/themes.md` e nella entry del tema Fjord; `THIRD_PARTY_NOTICES.md` resta generato da `scripts/generate-notices.mjs` e non viene toccato (Nido non include codice Nord, solo valori di colore).
- Id nuovi `high-contrast`, `paper`, `fjord` riservati: un file utente omonimo diventa errore "reserved" (possibile migrazione futura).

## Files

- `src/features/themes/main/builtin/graphite.ts` (created)
- `src/features/themes/main/builtin/dusk.ts` (created)
- `src/features/themes/main/builtin/classic-blue.ts` (created)
- `src/features/themes/main/builtin/snapshot.ts` (created)
- `src/features/themes/main/builtin/high-contrast.ts` (created)
- `src/features/themes/main/builtin/paper.ts` (created)
- `src/features/themes/main/builtin/fjord.ts` (created)
- `src/features/themes/main/builtins.ts` (modified)
- `src/features/themes/main/tokens.ts` (modified)
- `src/features/themes/main/builtins.test.ts` (modified)
- `src/features/themes/main/contrast.test.ts` (created)
- `docs/themes.md` (modified)
- `README.md` (modified)

## Verification

- Sul Mac: `pnpm exec vitest run src/features/themes` (56 passati, 14 in builtins.test, 4 in contrast.test), `pnpm exec eslint src/features/themes/main` pulito, `node scripts/check-tokens.mjs` pulito, `node scripts/check-licenses.mjs` pulito, `pnpm build` riuscito, `tsc` node e web senza errori.

## Commit proposti

- `refactor(themes): split built-in themes into modules`
- `test(themes): check built-in contrast and raise graphite secondary text`
