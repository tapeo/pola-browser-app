# Token di tema per forme, componenti e metriche per variante

## Change

Il sistema temi passa a un registro unico dei token (`token-registry.ts`) che genera i default CSS (`tokens.generated.css`), `theme.schema.json` e le tabelle in `docs/themes.md`. Aggiunti il tipo `radius` (px, %, `/` ellittico, `capsule`), `corner-shape`, `keyword`, `font-weight`, `number`, `metrics` dentro le varianti e i token Essentials; il CSS ora usa `border-hairline`, `focus-ring-width`, i pesi del font, `menu-shadow`/`popover-shadow`, `press-scale` e `corner-shape` globale.

## Decisions

- **Registro**: `src/features/themes/main/token-registry.ts` e' la fonte unica (default chiaro/scuro, descrizione, range, step, opzioni). `tokens.ts` espone `COLOR_TOKENS`, `METRIC_TOKENS`, `findToken`, `tokenDefault` e `FIXED_CSS_VARS`. `tokens.generated.css` e' committato; `tokens.css` lo importa e resta solo per le regole base.
- **Default con riferimento**: `tokenCssValue` aggiunge `px`/`ms` solo ai valori numerici; i default stringa come `essential-gap: var(--space-4)` o `essential-press-scale: var(--press-scale)` passano intatti (aggiungere `px` a un `var(...)` rende il valore non valido e la proprieta' CSS cade al default, es. `gap: 0`). Il test `keeps reference defaults unsuffixed` lo verifica.
- **Test di sincronia**: `tokens.test.ts` confronta `tokens.generated.css` e le tabelle tra i marcatori `<!-- color-tokens:start/end -->` e `<!-- metric-tokens:start/end -->` di `docs/themes.md` con l'output dei generatori. Dopo ogni modifica al registro vanno rigenerati (test temporaneo che chiama `generateTokensCss()` e `generateColorTokensTable()`/`generateMetricTokensTable()` da `token-docs.ts`) e aggiornate le tabelle.
- **Tipi metrica**: `length` (number -> px), `duration` (number -> ms), `number`, `font-weight` (intero 100–900), `font`, `easing`, `keyword` (allowlist per token), `corner-shape` (`round|squircle|bevel|notch|scoop|superellipse(k)`, k -10..10), `radius` (number 0..999 px, `capsule`, 1–4 valori px/% o `0`, facoltativo `/` + 1–4 valori). `step` valida i multipli (solo `essential-border-width` 0.5).
- **Radius**: `radius-xs..lg` restano `length` numerici perche' usati dentro `calc()`; i token di componente sono `radius`. In CSS `capsule` diventa `999px`.
- **Avatar concentrico**: in `resolve.ts`, se `essential-radius` e' un px puro (numero o `Npx`) e `essential-avatar-radius` non e' impostato dal tema, il resolver calcola `esterno - border-width - padding` (default 2 e 2). Negli altri casi `essential-avatar-radius` resta il default CSS `var(--essential-radius)`.
- **Varianti**: `variants.light|dark` accetta `metrics`; `resolveTheme` li applica dopo i `metrics` di primo livello. `serializeTheme` li scrive; `buildTemplate` usa `metrics: {}` nella variante.
- **Corner shape globale**: `tokens.css` imposta `corner-shape: var(--corner-shape)` su `*, *::before, *::after`; `essential-tile` e `essential-avatar` usano `var(--essential-corner-shape)` che di default e' `var(--corner-shape)`. Chromium senza supporto ignora la proprieta'.
- **Riferimenti `var()`/`color-mix()` nei valori del tema**: non accettati (i colori passano da `parseColor`). Sono rimasti per una fase successiva; gli esempi in `docs/themes.md` usano colori concreti.
- **check-tokens.mjs**: ora consente hex anche in `src/shared/renderer/ui/tokens.generated.css`.
- **Non toccati**: i builtin e il formato (resta `version: 1`); le metriche esistenti restano compatibili. I token nuovi hanno default uguali ai valori CSS precedenti.
- **CSS rifattorizzato**: sostituiti `0.5px solid` con `var(--border-hairline) solid`, `height: 0.5px` con il token, `0 0 0 3px/2px var(--focus-ring)` con `var(--focus-ring-width)`, `font-weight` 400/500/600/700 con i token, `scale(0.94)` con `var(--essential-press-scale)`, `box-shadow` di menu/popover con `menu-shadow`/`popover-shadow`.

## Files

- `src/features/themes/main/token-types.ts` (created)
- `src/features/themes/main/token-registry.ts` (created)
- `src/features/themes/main/token-format.ts` (created)
- `src/features/themes/main/token-css.ts` (created)
- `src/features/themes/main/token-docs.ts` (created)
- `src/features/themes/main/tokens.ts` (modified)
- `src/features/themes/main/parse.ts` (modified)
- `src/features/themes/main/resolve.ts` (modified)
- `src/features/themes/main/schema.ts` (modified)
- `src/features/themes/main/builtins.ts` (modified)
- `src/features/themes/main/tokens.test.ts` (modified)
- `src/features/themes/main/schema.test.ts` (modified)
- `src/features/themes/main/parse.test.ts` (modified)
- `src/features/themes/main/resolve.test.ts` (modified)
- `src/shared/renderer/ui/tokens.css` (modified)
- `src/shared/renderer/ui/tokens.generated.css` (created)
- `src/shared/renderer/ui/ui.css` (modified)
- `src/app/renderer/sidebar/sidebar.css` (modified)
- `src/app/renderer/settings/settings.css` (modified)
- `src/app/renderer/newtab/newtab.css` (modified)
- `src/app/renderer/downloads/downloads.css` (modified)
- `src/features/suggestions/renderer/suggestions.css` (modified)
- `scripts/check-tokens.mjs` (modified)
- `docs/themes.md` (modified)

## Verification

- `pnpm exec vitest run` (45 file, 284 test passati), `pnpm typecheck`, `pnpm exec eslint .`, `node scripts/check-tokens.mjs`, `pnpm build` puliti.
- Non verificato su app reale (Electron/Playwright): comportamento di `corner-shape` sul build Electron 45 e aspetto visivo di Essentials/menu/popover.

Proposta di commit: `feat(themes): add shape, component and variant tokens with a generated registry` (non committato).
