## Change

Il titolo della toolbar Downloads usa `--text-heading` al posto di `--text-title` e fissa l'interlinea di titolo e summary, così resta proporzionato anche nei temi che gonfiano `text-title` fino a 28px dentro una toolbar fissa da 52px.

## Decisions

- `.downloads-title`: `font-size: var(--text-heading)`, `font-weight: var(--font-weight-semibold)`, `line-height: 1.2`; `<h1>` invariato.
- `.downloads-summary`: `line-height: 1.25` esplicito (prima ereditava `normal`).
- `.downloads-toolbar` resta 52px con `padding: 0 var(--space-8) 0 84px` e `.downloads-heading` gap `var(--space-1)`; traffic lights a `{x: 18, y: 19}`.
- Nessun nuovo token di tema e nessuna modifica agli altri usi di `--text-title` (Settings h2, Welcome, New tab, tile statistiche): sono fuori da toolbar ad altezza fissa.
- Scartati `clamp()` in px, moltiplicatori su `--text-body` e un token dedicato: romperebbero i temi con `text-body` grande o sarebbero usati da un solo selettore.
- La entry precedente `2026-12-17_18-08_ridisegno-finestra-download` è già stata inclusa nel commit `cd105ed` di un'altra thread e non va toccata.

## Files

- `src/app/renderer/downloads/downloads.css` (modified)
- `changes/2026-12-17_18-13_titolo-toolbar-downloads/README.md` (created)

## Verification

- `pnpm test`, `pnpm typecheck`, `pnpm lint` (license + check-tokens), `pnpm build`: verdi.
- Controllo visivo su Mac con System, Slack, Paper e Terminal Paper e rigenerazione di `e2e/screenshots.mjs` se include Downloads: da fare sul Mac.
