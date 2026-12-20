## Change

Fase b2: due nuovi temi inclusi pensati per il CSS, Blueprint (griglia tecnica in due modalità) e Risograph (grana e sovrastampa, solo chiaro), entrambi opachi, senza animazioni e con contrasto `full`.

## Decisions

- `blueprint` (`builtin/blueprint.ts`, `BLUEPRINT_RAW`): `appearance: 'system'`, `vibrancy: false`, due varianti complete; CSS come array di righe unite con `\n` (`BLUEPRINT_CSS`) con soli agganci stabili: griglia maggiore/minore con gradienti su `content`/`downloads-content`/`sidebar`/`settings-nav`, monospace su url bar/folder header/titoli impostazioni, outline tratteggiato su tab attiva e voce impostazioni attiva, doppia riga sopra il footer, bordi tratteggiati sulle righe download. Nessuna immagine, nessun movimento.
- `risograph` (`builtin/risograph.ts`, `RISOGRAPH_RAW`): `appearance: 'light'`, `vibrancy: false`, colori top-level completi, metriche raggi; CSS (`RISOGRAPH_CSS`) con grana SVG inline via custom property `--riso-grain` in `url("data:image/svg+xml,...")`, punti halftone su `content`, ombre offset rosa/blu su essentials/tab attiva/voce impostazioni attiva (sempre `:not(:focus-visible)` per non coprire il focus ring), evidenziatore giallo su hover delle righe sidebar, ombra disallineata sui titoli impostazioni. Nessun movimento.
- Registrati in coda: `BUILTIN_SOURCES` di `builtins.ts` e `BUILTIN_THEME_IDS` di `tokens.ts` (`RESERVED_IDS` li eredita); tier `full` in `contrast.test.ts`; aspettative in `builtins.test.ts`; id riservati aggiornati in `docs/themes.md`; descrizioni nei bullet built-in di `guide-template.md` e `docs/themes.md`; README a "twelve built-in themes"; `docs/design.md` rigenerato con `POLA_WRITE_THEME_GUIDE=1`.
- E2E: selezione di Blueprint e Risograph senza errori né warning nel view; le ricette si provano nel test CSS. Nomi generici e grafica originale; i vecchi temi ispirati a brand restano fuori da questa fase.

## Files

- `src/features/themes/main/builtin/blueprint.ts`, `risograph.ts` (created)
- `src/features/themes/main/builtins.ts`, `tokens.ts`, `builtins.test.ts`, `contrast.test.ts` (modified)
- `src/features/themes/main/guide-template.md`, `docs/design.md` (modified)
- `docs/themes.md`, `README.md` (modified)
- `e2e/tests/themes.spec.ts` (modified)

## Verification

- `pnpm typecheck`, `pnpm test` (93 file, 596 test), `pnpm lint`, `pnpm build` verdi. E2e aggiornato da eseguire sul Mac con display; controllo visivo Blueprint (chiaro/scuro) e Risograph (chiaro) con `e2e/screenshots.mjs`, poi rimuovere gli screenshot.
