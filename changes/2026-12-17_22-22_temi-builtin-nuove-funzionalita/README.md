## Change

I temi inclusi usano alcune delle nuove capacità dello schema, restando fedeli alla loro identità; nessun tema incluso usa `layout` (un tema non deve cambiare il layout di chi lo sceglie).

## Decisions

- `high-contrast`: metriche di accessibilità `icon-stroke-width` 2.25, `border-hairline` 1, `focus-ring-width` 4, `ring-width` 2, `selection-ring-width` 3, `scrollbar-thickness` 10.
- `terminal-paper`: `icons` back→`arrow-left`, forward→`arrow-right`, `icon-stroke-width` 1.5. Niente `density: "compact"`: imposta già tutte le chiavi di `COMPACT_METRICS`.
- `paper`: `icon-stroke-width` 1.5. `snapshot`: `icon-stroke-width` 2; il campo `css` resta (esempio documentato della via di fuga).
- `dusk`: `material: "hud"` (ha `vibrancy: true`); da verificare a occhio sul Mac. `paper` e `fjord` restano opachi.
- `slack`, `graphite`, `fjord`, `classic-blue` invariati: `panel-blur` non si vede con superfici opache, i gradienti su `window-bg`/`text-bg`/`chrome-bg` rompono il test di contrasto, e `regions` non disegna lo sfondo della sidebar.
- Fase B (non fatta, richiede sì esplicito dell'utente): token `sidebar-bg` e `panel-bg`, contrasto per regione, poi `regions`/gradienti/blur hanno effetto anche sui temi inclusi.

## Files

- `src/features/themes/main/builtin/high-contrast.ts`, `terminal-paper.ts`, `paper.ts`, `snapshot.ts`, `dusk.ts` (modified)
- `src/features/themes/main/builtins.test.ts` (modified)
- `docs/themes.md` (modified)

## Verification

- `pnpm typecheck`, `pnpm test`, `pnpm lint` sul client.
