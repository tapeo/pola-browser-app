## Change

I bottoni hanno token propri con coppie testo/sfondo verificate: prima un primario disabilitato metteva `label-3` sopra `accent` (tra 1,02:1 e 2,38:1 in tutti i temi) e il primario di System restava sotto 4,5:1.

## Decisions

- **Token** (gruppo `Buttons`): `button-bg`, `button-text`, `button-border`, `button-plain-text`, `button-primary-bg`, `button-primary-bg-hover`, `button-primary-text`, `button-disabled-bg`, `button-disabled-text`. `ui.css` non usa più `accent`, `selection-text` o `label-3` per `.ui-button`.
- **Primario derivato** (`button-vars.ts`): se tema, regione o parte imposta `accent` o `selection-text`, lo sfondo è l'accent scurito o schiarito fino al 20% per tenere `selection-text` a 4,5:1; se non basta, il testo diventa bianco o nero. I valori espliciti del tema non vengono corretti.
- **Disabilitato**: fondo piatto neutro in tutte le varianti, senza bordo né accent; `plain` resta trasparente. Non tornare a `label-3`: è pensato per dettagli, non per testo di bottoni.
- **Hover e pressed** del bottone normale: `color-mix` opaco tra testo e sfondo (6% e 12%), non più un fill traslucido che faceva sparire il fondo.
- `plain` usa `label` invece di `label-2`, così si distingue dal disabilitato.
- `.ui-button:focus-visible` ripristina l'anello di focus, che `box-shadow: var(--control-shadow)` copriva.
- `.license-banner` usa `label` (il giallo di System era a 1,28:1); `.ui-emoji-show-all` usa `link`.
- Il CSS personalizzato che ridefinisce `--accent`, `--label` o `--text-bg` su un sottoalbero non aggiorna i token `button-*`: usare `regions` o `parts`, oppure impostare anche i token dei bottoni.
- Non toccati: `selection-text` derivato da `base.accent` e le icone disabilitate (`label-3`).

## Files

- `src/features/themes/main/button-vars.ts`, `button-vars.test.ts` (created)
- `src/features/themes/main/color.ts`, `resolve-vars.ts`, `resolve.ts`, `parts-resolve.ts`, `token-registry.ts`, `contrast.test.ts`, `guide-template.md`, `builtin/high-contrast.ts` (modified)
- `src/shared/renderer/ui/ui.css`, `tokens.generated.css`, `src/app/renderer/sidebar/sidebar.css` (modified)
- `docs/design.md`, `docs/themes.md` (modified)

## Verification

Sul client: `pnpm test` (139 file, 883 test), `pnpm typecheck`, `pnpm lint`. Confronto di `ui.css` con il tema System in `prima-dopo.png`. App reale ed e2e non eseguiti.
