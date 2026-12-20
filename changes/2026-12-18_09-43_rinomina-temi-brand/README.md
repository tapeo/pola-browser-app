## Change

Rinomina e aggiorna i tre temi inclusi ispirati a brand: Slack → Plum, Snapshot → Gallery, NieR: Automata → Dossier, con paletta/CSS ripuliti dai riferimenti riconoscibili e mappatura delle vecchie selezioni salvate.

## Decisions

- Id e nomi: `plum`/Plum (`plum.ts`, `PLUM_RAW`), `gallery`/Gallery (`gallery.ts`, `GALLERY_RAW`), `dossier`/Dossier (`dossier.ts`, `DOSSIER_RAW`); ordine in `BUILTIN_THEME_IDS` e `BUILTIN_SOURCES` invariato (plum, graphite, dusk, classic-blue, gallery, high-contrast, paper, fjord, terminal-paper, dossier, blueprint, risograph). CSS Dossier: `--nier-grid`/`--nier-hard` → `--dossier-grid`/`--dossier-hard`, `NIER_CSS` → `DOSSIER_CSS`.
- Plum: rimossa `Salesforce-Sans` da `font-sans` (tutti e tre i blocchi metrici); sidebar/regione e ombre spostate da viola Slack a prugna (`#2d1838`, `#3a2246`, `#4d3159`, `#3f2a4a`, `rgb(77, 49, 89)` in menu/popover shadow, `rgba(77, 49, 89, 0.16)` in essential shadow); `profile-red`/`essential-border-crashed` `#e01e5a` → `#e03131`. Restano accento `#730394`, chrome `#f9f0ff`/`#120716` e il resto; tier `full`.
- Gallery: gradiente linea sidebar `linear-gradient(to right, #20c997 0%, #339af0 50%, #845ef7 100%)`; accenti/selection/link/profile blu-viola nuovi (light accent `#3b5bdb`, link `#2b44b0`, selection `#3b5bdb`; dark accent `#5c7cfa`, selection `#4263eb`, link `#91a7ff`; top-level e override dark di red/pink/purple aggiornati). Tier resta `standard`.
- Dossier: tolti i due archi concentrici SVG da entrambe le regole `content` (restano path/halftone/grana/griglia); `background-size` 520px×2 + 5px×2, position `left top, right bottom, 0 0, 0 0`, repeat `no-repeat, no-repeat, repeat, repeat`. Palette, metriche, font e tier `full` invariati.
- Vecchi id: `RETIRED_THEME_IDS = { slack: 'plum', snapshot: 'gallery', 'nier-automata': 'dossier' }` in `tokens.ts`, inclusi in `RESERVED_IDS`; `currentThemeId(id)` in `slots.ts` mappa solo le chiavi proprie (`Object.hasOwn`). `startThemes` mappa `lightId`, `darkId`, `legacyId` all'avvio, ripersiste se cambiato; `reservedThemeIds()` aggiunge anche i retired così `uniqueUserThemeId`/import vedono gli stessi id di `parse.ts`. Niente bump di versione slice (resta 2). App vecchie con i nuovi id cadono su System (`missing`), accettato.
- Test/docs aggiornati: tier e test built-in con nuovi valori (Plum senza Salesforce, Gallery `#845ef7`, Dossier `--dossier-grid` e senza `circle`), `slots.test` per `currentThemeId`, `tokens.test` per retired/built-in/reserved, `resolve`/`summaries` nuovi id, e2e con `dossier`/`--dossier-grid`, bullet built-in in `guide-template.md`/`docs/themes.md` con frase sui vecchi id riservati, `docs/design.md` rigenerato.

## Files

- `src/features/themes/main/builtin/plum.ts` (renamed from `slack.ts`), `gallery.ts` (renamed from `snapshot.ts`), `dossier.ts` (renamed from `nier-automata.ts`) (modified)
- `src/features/themes/main/{builtins,tokens,slots,index}.ts`, `builtins.test.ts`, `contrast.test.ts`, `resolve.test.ts`, `summaries.test.ts`, `slots.test.ts`, `tokens.test.ts` (modified)
- `src/features/themes/main/guide-template.md`, `docs/design.md`, `docs/themes.md` (modified)
- `e2e/tests/themes.spec.ts` (modified)

## Verification

- `pnpm typecheck`, `pnpm test` (93 file, 598 test), `pnpm lint`, `pnpm build` verdi. E2e aggiornato da eseguire sul Mac con display; prova manuale migrazione: `themes.lightId: "slack"`, `darkId: "nier-automata"` in `state.json` → all'avvio Plum/Dossier selezionati e `state.json` riscritto con i nuovi id.
