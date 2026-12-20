## Change

Haze in modalità chiara attenua la tinta lavanda verso il grigio, con la variante "Meno lavanda" scelta dopo aver provato anche "Quasi grigio" (troppo vicino a System): resta il carattere del tema ma si scontra meno con i colori dei siti.

## Decisions

- Solo modalità chiara: `--haze-wash` e `sidebar-bg` da `#c9cae2 → #cecce0 → #d3cfde` a `#d0d1e0 → #d3d2df → #d7d4dd`, `chrome-bg` da `#cecde0` a `#d3d2df` (stop intermedio). La variante scura non cambia.
- Descrizione aggiornata da "lavender-gray" a "gray-lavender" in `docs/themes.md`, `guide-template.md` e `docs/design.md`.

## Files

- `src/features/themes/main/builtin/haze.ts` (modified)
- `src/features/themes/main/builtins.test.ts` (modified)
- `docs/themes.md`, `docs/design.md`, `src/features/themes/main/guide-template.md` (modified)

## Verification

- Sul client: `pnpm vitest run builtins.test.ts contrast.test.ts slots.test.ts themeCatalog.test.ts`, 39/39 passati.
