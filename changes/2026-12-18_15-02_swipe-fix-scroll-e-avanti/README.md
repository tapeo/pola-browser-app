## Change

Corretti due difetti dello swipe del touchpad: alcuni siti non scorrevano più in orizzontale e lo swipe in avanti non navigava dopo il ritorno indietro.

## Decisions

- La catena di scorrimento usa `event.composedPath()` (più fallback su `parentElement`), così vede i contenitori dentro gli Shadow DOM aperti; `overflow-x: overlay` vale come scrollabile.
- Il listener wheel è registrato solo nel frame top-level (`window.top === window`): nelle iframe lo swipe non viene intercettato e lo scroll/chaining resta al contenuto e alla pagina padre.
- Il controllo di scorrimento distingue `direction: rtl` (scrollLeft negativo): `scrollLeft` confrontato con `maxScroll` nel verso giusto, così i contenitori RTL restano alla pagina.
- Il cooldown di 500 ms in `navigation/main` è per direzione (`{ at, direction }`): blocca solo lo stesso verso (inerzia dopo il cambio pagina), non l'immediato swipe inverso indietro→avanti.
- Regressione e2e estesa: inversione immediata avanti senza pausa, contenitore scrollabile normale e Shadow DOM non vengono sequestrati.

## Files

- `src/features/navigation/preload/index.ts` (modified)
- `src/features/navigation/main/index.ts` (modified)
- `e2e/tests/tabs.spec.ts` (modified)
- `docs/architecture.md` (modified)
- `changes/2026-12-18_15-02_swipe-fix-scroll-e-avanti/README.md` (created)

## Verification

- Sul Mac: `pnpm build`, e2e `touchpad swipe` (inclusi inversione immediata e scorrimento normale/Shadow DOM), `eslint` su `src/features/navigation` e `src/app/preload/tab.ts`, `vitest` su `shared/swipe.test.ts`.
- `pnpm typecheck` e `pnpm test` completi falliscono su file non toccati da questa modifica (`src/app/renderer/tabdrop/TabDrop.tsx`, `src/features/themes/main/hooks.test.ts`, work in corso su `tab-drop`).
