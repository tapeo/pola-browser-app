## Change

Fase B dello schema temi: `sidebar-bg` e `panel-bg` con gradienti/immagini ammessi solo sui token di sfondo, ripropagazione dei token derivati nelle regioni, contrasto per regione e per `panel-bg`; usata solo da tre temi dedicati.

## Decisions

- Nuovi token colore: `sidebar-bg` (default `transparent`, disegnato da `.sidebar` e `.settings-nav`), `panel-bg` (default `var(--text-bg)`, sfondo di menu/popover/schede flottanti in `sidebar.css` e `ui.css`). `chrome-bg`, `sidebar-bg`, `panel-bg` hanno il flag `image` in `token-types.ts`.
- Gradient e `data:image` sono accettati solo dai token con `image`; sugli altri il valore viene scartato con un warning (lettura tollerante). Schema: pattern esteso solo sui token `image`, pattern colore semplice sugli altri.
- `resolve.ts`: una regione che cambia una dipendenza riemette i token con default `var(--x)` (chiusura transitiva: `scrollbar-thumb`, `essential-border`, `panel-bg`, `essential-avatar-radius`, …); non riemette i token definiti esplicitamente dal tema/variante.
- `panel-blur` agisce solo sui pannelli dentro il renderer della finestra; rimosso da `newtab.css` e `suggestions.css` (view trasparente separata). Default `panel-bg` = `var(--text-bg)`.
- `contrast.test.ts`: per ogni regione con `sidebar-bg` opaco applica le regole del tier (escluse quelle `content`) contro `sidebar-bg`; `panel-bg` diverso dal default è verificato per `label` e `label-2` sovrapposto a `window-bg`. Gradienti/immagini su `sidebar-bg` saltati.
- Temi dedicati: `classic-blue` usa `sidebar-bg` con gradiente `calc(var(--sidebar-header-height) - 1px)` e `transparent`, resta senza `css`; `slack` ha la sidebar melanzana in `variants.light.regions.sidebar` (colori completi, profili ed essentials compresi); `dusk` ha `panel-bg: #1f1814c7` e `panel-blur: 24`. Snapshot tiene il suo `css` come esempio; gli altri temi restano invariati.

## Files

- `src/features/themes/main/token-registry.ts`, `token-types.ts`, `parse.ts`, `schema.ts`, `resolve.ts` (modified)
- `src/shared/renderer/ui/tokens.generated.css` (modified)
- `src/app/renderer/sidebar/sidebar.css`, `src/app/renderer/settings/settings.css`, `src/shared/renderer/ui/ui.css`, `src/app/renderer/newtab/newtab.css`, `src/features/suggestions/renderer/suggestions.css` (modified)
- `src/features/themes/main/builtin/classic-blue.ts`, `slack.ts`, `dusk.ts` (modified)
- `src/features/themes/main/{builtins,parse,resolve,schema,contrast}.test.ts` (modified)
- `docs/themes.md` (modified)

## Verification

- `pnpm typecheck`, `pnpm test`, `pnpm lint` sul client; confronto visivo di classic-blue, slack e dusk sul Mac.
