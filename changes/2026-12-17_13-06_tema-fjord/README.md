# Tema built-in Fjord

## Change

Aggiunto il tema built-in `fjord` ("Fjord"): tema freddo ispirato alla palette Nord (MIT), con superfici blu-grigio e accenti frost, opaco in chiaro e scuro.

## Decisions

- Nome e id neutri (`fjord` / "Fjord"); l'id è riservato e un file utente `fjord.json` diventa errore "reserved" (possibile migrazione futura).
- `appearance: 'system'` con varianti `light` e `dark`; `vibrancy: false`; materiale `#e5e9f0` in chiaro e `#272c36` in scuro.
- Colori adattati da Nord: in chiaro accento/selezione `#4c6a92` (più scuro del Frost originale per superare 4.5:1 con testo bianco), in scuro accento/selezione `#88c0d0` con `selection-text #2e3440`, testo `#2e3440`/`#eceff4`; profili dalle tinte Aurora/Frost con rosa, rosso e arancio schiariti in scuro per superare 3:1. Nessuna metrica e nessun CSS (valori di default dell'app).
- Attribuzione: "colors are adapted from the Nord palette by Arctic Ice Studio and Sven Greb (MIT license)" in `docs/themes.md` e in questa entry; `THIRD_PARTY_NOTICES.md` non cambia perché Nord non è codice distribuito (solo ispirazione di valori colore).
- Test di contrasto livello `full` (minimi: label 10.26/8.73, label-2 6.06/7.45, label-3 3.86/4.45, link 4.81/5.03, accent 4.56/5.03, focus 3.81/3.83, selection-text 5.55/6.24, profili >=4/3.55).

## Files

- `src/features/themes/main/builtin/fjord.ts` (created)
- `src/features/themes/main/tokens.ts` (modified)
- `src/features/themes/main/builtins.test.ts` (modified)
- `src/features/themes/main/contrast.test.ts` (created)
- `docs/themes.md` (modified)
- `README.md` (modified)

## Verification

- `pnpm exec vitest run src/features/themes` (56 passati), ESLint sui file toccati, `check-tokens`, `check-licenses`, `pnpm build`, `tsc` node e web senza errori. Controllo visivo consigliato sul Mac in Settings › Appearance (chiaro/scuro).

## Commit proposto

- `feat(themes): add fjord built-in theme`
