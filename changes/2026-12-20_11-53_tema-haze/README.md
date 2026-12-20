# Change

Aggiunto il tredicesimo tema incluso `haze` (Haze), ispirato al browser Arc: chrome lavanda-grigio con sfondo grained in chiaro, chrome viola-inchiostro con sfondo grained in scuro, superfici opache, pillole traslucide su tab attiva e voce impostazioni attiva, menu sfocati.

# Decisions

- Stile Arc verificato sull'app installata sul Mac e su uno screenshot pubblico: la sidebar è un gradiente lavanda-grigio con texture di grana (in Arc i window theme hanno overlay `grain` 155×155 ARGB e `grain_metal`), testo quasi nero, tab selezionata come pillola bianca traslucida, contenuti bianchi con angoli arrotondati e blu come accento. Palette chiara campionata dallo screenshot (#c9cae2 → #d3cfde); variante scura derivata in viola-inchiostro.
- `haze` (`builtin/haze.ts`, `HAZE_RAW`): `appearance: 'system'`, `vibrancy: false`, `base` chiaro e varianti complete (colori e base scuri in `variants.dark`), tier `full` nel contrasto. Metriche: SF system font, raggi 3/5/7/9/12, `row-height` 30, `panel-blur` 20, Essentials quadrati 32px senza bordo, transizioni brevi.
- CSS (`HAZE_CSS`) come array di righe: grana SVG inline (`feTurbulence` + `feColorMatrix`, rumore RGB colorato a bassa opacità costante come la texture `grain` di Arc 310×310) e gradiente `--haze-wash` su `sidebar`, `settings-nav`, `downloads-toolbar` e `downloads-footer`; pillola attiva su `tab-row` e `settings-nav-item`; hover morbidi; ombra sul contenuto impostazioni; `prefers-reduced-motion` azzera le transizioni. Solo agganci stabili, nessuna classe, nessun `data-theme-id`.
- Rifinitura dopo verifica su screenshot Pola scuro: grana più fine e sottile con rumore colorato (prima mono e troppo marcata), gradiente scuro rialzato per compensare il velo di grana, ombre in chiaro tinte viola-lavanda e in scuro viola-inchiostro (niente nero puro), campo URL e bordi footer più discreti, sfondo avatar Essentials quasi trasparente.
- Fallback senza CSS: `sidebar-bg` resta il gradiente lavanda/inchiostro e `chrome-bg` il colore medio; `panel-bg` è traslucido con blur.
- Nomi generici e grafica originale: nessun riferimento al brand nel nome o nel file.
- Registrato in coda: `BUILTIN_SOURCES` di `builtins.ts` e `BUILTIN_THEME_IDS` di `tokens.ts`; tier `full` in `contrast.test.ts`; aspettative in `builtins.test.ts`; id riservati, tabella e descrizione in `docs/themes.md`, `guide-template.md`, `docs/design.md`; README a "thirteen built-in themes"; selezione in `e2e/tests/themes.spec.ts`.

# Files

- `src/features/themes/main/builtin/haze.ts` (created)
- `src/features/themes/main/builtins.ts`, `tokens.ts`, `builtins.test.ts`, `contrast.test.ts` (modified)
- `src/features/themes/main/guide-template.md`, `docs/design.md`, `docs/themes.md`, `README.md` (modified)
- `e2e/tests/themes.spec.ts` (modified)
- `changes/2026-12-20_11-53_tema-haze/README.md` (created)

# Verification

- Sul Mac: `pnpm typecheck`, `pnpm lint`, `pnpm test`, `pnpm build` verdi; test e2e dei temi 3/3 passati. La texture `grain` di Arc (310×310) è stata estratta dall'app installata per confrontare grana e ombre.
