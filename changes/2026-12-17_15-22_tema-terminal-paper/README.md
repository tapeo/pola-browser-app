## Change

Aggiunto il tema built-in `terminal-paper` ("Terminal Paper"), adattivo con palette chiara e scura, tipografia monospaziata, angoli squadrati, ombre piatte e controlli compatti.

## Decisions

- Nome `Terminal Paper`, id `terminal-paper`; l'id e' riservato e un file utente `terminal-paper.json` diventa errore "reserved".
- `appearance: 'system'`: la palette chiara sta in `base`/`colors`, quella scura in `variants.dark`, che ridefinisce tutti i colori; il tema sta in entrambi gli slot (Light theme e Dark theme).
- `vibrancy: false`; `chrome-bg` `#ece4d3` in chiaro e `#181614` in scuro; `window-bg` `#faf6ed` / `#1f1d1a`; accento verde `#3a6b4c` / `#8fb996`; selection invertita rispetto al tema.
- Metriche: font di sistema monospazio (`ui-monospace, SFMono-Regular, Menlo, Consolas, 'Liberation Mono', monospace`) per sans e mono, radius 0 su tutte le scale, `essential-radius` e `essential-avatar-radius` 0, `border-hairline` 1, `focus-ring-width` 2, `press-scale` 1, `row-height` e `control-height` 26, transizioni 100/150 ms con easing `linear`, testi 15/13/13/12/11/10.
- Nessun CSS; il test di contrasto lo valuta al livello `full`.

## Files

- `src/features/themes/main/builtin/terminal-paper.ts` (created)
- `src/features/themes/main/builtins.ts` (modified)
- `src/features/themes/main/tokens.ts` (modified)
- `src/features/themes/main/builtins.test.ts` (modified)
- `src/features/themes/main/contrast.test.ts` (modified)
- `docs/themes.md` (modified)
- `README.md` (modified)

## Verification

`pnpm typecheck`, ESLint sui file toccati, `node scripts/check-tokens.mjs`, `pnpm test` (45 file, 286 test passati) puliti.

Commit proposto: `feat(themes): add terminal paper built-in theme`
