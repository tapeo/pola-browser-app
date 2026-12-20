# Tema built-in Paper

## Change

Aggiunto il tema built-in `paper` ("Paper"): tema chiaro fisso, opaco, con toni carta caldi, testo inchiostro scuro, accento rosso mattone e interfaccia serif (Charter, Iowan Old Style, Georgia).

## Decisions

- Nome e id neutri (`paper` / "Paper"); l'id è riservato e un file utente `paper.json` diventa errore "reserved" (possibile migrazione futura).
- `appearance: 'light'` fissa (il concept è chiaro per natura; una variante dark si sovrapporrebbe a Dusk e forzerebbe anche i siti in modalità chiara); `vibrancy: false`; `chrome-bg` `#ede6d8`.
- Palette: carta `#f6f1e7`, superfici `#fcfaf5`, inchiostro `#2b2620`, label-2 `#5c5448`, label-3 `#7a7163`, accento e selezione `#a33a24`, link `#8f3220`, separatori `#d9cfbc`, 8 profili in toni terrosi; body 14, righe 30, controlli 26, radius 2/3/4/6.
- Font: `Charter, 'Iowan Old Style', Georgia, serif` (Charter incluso in macOS da Big Sur, Georgia come ripiego); mono `ui-monospace, 'SF Mono', Menlo, monospace`. Se il rende a 10-11px su schermi non Retina o nel campo indirizzo non convince, tornare al font di sistema cambiando una sola riga.
- Nessun CSS; il test di contrasto lo valuta al livello `full` (label 12.07, label-2 6.0, label-3 3.87, link 7.05, accent 5.30, focus 3.74, selection-text 6.59, profili >=3.92).

## Files

- `src/features/themes/main/builtin/paper.ts` (created)
- `src/features/themes/main/tokens.ts` (modified)
- `src/features/themes/main/builtins.test.ts` (modified)
- `src/features/themes/main/contrast.test.ts` (created)
- `docs/themes.md` (modified)
- `README.md` (modified)

## Verification

- `pnpm exec vitest run src/features/themes` (56 passati), ESLint sui file toccati, `check-tokens`, `check-licenses`, `pnpm build`, `tsc` node e web senza errori. Controllo visivo consigliato sul Mac in Settings › Appearance (font, riga attiva, Duplicate).

## Commit proposto

- `feat(themes): add paper built-in theme`
