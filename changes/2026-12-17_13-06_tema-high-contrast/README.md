# Tema built-in High contrast

## Change

Aggiunto il tema built-in `high-contrast` ("High contrast") per la leggibilità massima: testo nero su bianco o bianco su nero, superfici opache, bordi scuri, elementi rialzati con contorno da 1px, focus ring pieno nel colore dell'accento e testo leggermente più grande (body 14).

## Decisions

- Nome e id neutri (`high-contrast` / "High contrast"); l'id è ora riservato e un file utente `high-contrast.json` diventa errore "reserved" (possibile migrazione futura).
- `appearance: 'system'` con varianti `light` e `dark`; `vibrancy: false`; materiale opaco `#f2f2f2` in chiaro e `#000000` in scuro.
- Palette e metriche complete nel modulo `builtin/high-contrast.ts`: testo `#000000`/`#ffffff`, bordi `#6b6b6b`/`#9e9e9e`, accento e focus `#0040b0` (chiaro) e `#6cb6ff` (scuro), selezione con testo bianco/nero, 8 colori profilo ad alto contrasto, ombre come contorni, text-title 18, text-body 14, row-height 30, control-height 26, chip-height 22.
- Nessun CSS: i confini vengono da `separator` e dalle ombre; Duplicate non perde nulla. Il test di contrasto lo valuta al livello `strict` (label 12:1, label-2 7:1, label-3/placeholder 4.5:1, link 7:1, accent/focus 4.5:1, selection-text 7:1, separator 3:1, profili 4.5:1).

## Files

- `src/features/themes/main/builtin/high-contrast.ts` (created)
- `src/features/themes/main/tokens.ts` (modified)
- `src/features/themes/main/builtins.test.ts` (modified)
- `src/features/themes/main/contrast.test.ts` (created)
- `docs/themes.md` (modified)
- `README.md` (modified)

## Verification

- `pnpm exec vitest run src/features/themes` (56 passati), ESLint sui file toccati, `check-tokens`, `check-licenses`, `pnpm build`, `tsc` node e web senza errori. Controllo visivo consigliato sul Mac in Settings › Appearance (chiaro/scuro, focus da tastiera, popover).

## Commit proposto

- `feat(themes): add high contrast built-in theme`
