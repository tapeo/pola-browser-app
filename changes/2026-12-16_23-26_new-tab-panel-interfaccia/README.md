## Change

Il pannello New tab diventa una command sheet macOS a due fasce (input hero + footer contestuale) con ombra propria, superfici e gerarchia coerenti con il tema, e più compatta in altezza.

## Decisions

- **Struttura**: `.new-tab-panel` 560×96 px con `NEW_TAB_SHADOW_PADDING = 36` (la view trasparente resta 632×168). Fascia input 55 px (icona `search` + campo borderless + badge `＋ New tab` a campo vuoto), hairline `0.5px separator`, footer 40 px (`fill-4`) con `Open in` + chip profilo con `chevronDown` a sinistra e hint tastiera `↩ Open` / `esc Close` a destra (`Keycap`).
- **Focus**: l'input è trasparente e senza anello (`:focus-visible { box-shadow: none }`); il focus si legge da caret `accent` e icona `search` che passa da `label-3` a `label-2`. La chip profilo mantiene il focus ring globale.
- **Superfici**: pannello su `var(--window-bg)` opaco (niente `backdrop-filter`: la view è un WebContentsView separato e non può sfocare la pagina sotto), raggio `calc(var(--radius-lg) + 2px)`, `overflow: hidden` per il footer, animazione d'ingresso `.is-open` (`new-tab-in`, `duration-fast`/`ease-swift`, rispettata da `prefers-reduced-motion`).
- **Nuovo token `--panel-shadow`** (shadow, nero-alpha in light e dark, mai bianco): definito in `tokens.css` nei 4 blocchi, registrato in `COLOR_TOKENS` di `tokens.ts` e documentato in `docs/themes.md`. `newtab.css` non contiene colori hex; usare `--panel-shadow` per i pannelli flottanti.
- **Vincoli e2e**: restano `.new-tab-input`, `[data-testid="new-tab-profile-chip"]`, `role="dialog" aria-label="New tab"`. La view non viene mai nascosta via CSS quando `newTab.open` è falso (solo animazione d'ingresso), per non perdere il focus al primo frame.
- **Responsive** (larghezza view): sotto 480 px si nascondono gli hint, sotto 420 px anche il badge e il nome profilo si accorcia a 120 px.
- **Scope**: suggerimenti/recents scartati: `ViewState` non espone cronologia/top sites e servirebbe resize dinamico della view. Da trattare come feature separata.
- **Gotcha**: `padding: 36px` di `.new-tab-overlay` deve restare uguale a `NEW_TAB_SHADOW_PADDING`. Il padding assorbe l'ombra: clic nella fascia d'ombra chiude ancora il pannello.

## Files

- `src/features/navigation/renderer/NewTabPanel.tsx` (modified)
- `src/app/renderer/newtab/newtab.css` (modified)
- `src/features/navigation/main/panelBounds.ts` (modified)
- `src/features/navigation/main/panelBounds.test.ts` (modified)
- `src/shared/renderer/ui/tokens.css` (modified)
- `src/features/themes/main/tokens.ts` (modified)
- `docs/themes.md` (modified)

## Verification

- Sul Mac (client): `eslint` sui file toccati, `scripts/check-tokens.mjs`, `vitest` su `panelBounds.test.ts`, `tokens.test.ts`, `schema.test.ts`, `parse.test.ts` (11 passed), `pnpm build` ok, e2e `newtab.spec.ts` (2 passed) e `themes.spec.ts` (1 passed).
- `pnpm typecheck`, `pnpm lint` e `pnpm test` completi falliscono su errori preesistenti non correlati (`src/features/spaces/main/folderState.ts`, `import-plan.test.ts`, `state.test.ts`, `zen-plan.ts`). Non verificati a vista: resa del nuovo pannello in light/dark, Graphite, Dusk, focus ring da tastiera e finestra stretta.
