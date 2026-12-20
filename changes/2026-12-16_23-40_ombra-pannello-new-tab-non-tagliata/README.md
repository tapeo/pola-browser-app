## Change

L'ombra sotto il pannello New tab non viene più tagliata dal bordo della view trasparente: il padding verticale della view passa da 36 a 48 px, quanto serve all'ombra `--panel-shadow` del tema scuro (`0 14px 32px`).

## Decisions

- `NEW_TAB_SHADOW_PADDING = 48` in `panelBounds.ts` e `padding: 48px` di `.new-tab-overlay` restano uguali: la view passa da 632×168 a 656×192 px, il pannello resta 560×96.
- 36 px non bastavano: l'ombra si estende di `offset + blur`, cioè 46 px in scuro (`14 + 32`) e 38 in chiaro (`12 + 26`), quindi il bordo della view tagliava gli ultimi ~10 px di sfumatura (riga netta visibile sotto il pannello).
- Se `--panel-shadow` di un tema supera `offset + blur = 48`, alzare il padding in entrambi i punti.

## Files

- `src/features/navigation/main/panelBounds.ts` (modified)
- `src/app/renderer/newtab/newtab.css` (modified)

## Verification

- Sul Mac (client): `vitest` su `panelBounds.test.ts` (3 passed), `eslint` sui file toccati, `scripts/check-tokens.mjs` e `tsc -p tsconfig.node.json` puliti.
- Verifica del difetto sul PNG segnalato: ombra scura troncata a 36 px sotto il pannello (valore 48 → 50 di colpo), con 48 px la coda sfuma fino al fondo come previsto.
