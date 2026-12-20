## Change

L'icona del tab non mostra più il fallback con lettera su sfondo accent durante il caricamento: mostra lo stato reale (icona, spinner in attesa, globo neutro se la pagina non ha favicon).

## Decisions

- `TabRuntime.faviconPending` è true dal `did-start-navigation` cross-document con URL cambiato (e da `openUrl`), false quando la favicon viene salvata o la richiesta finale (`did-finish-load`) si conclude senza icona; safety exit in `did-fail-load` (escluso -3), `render-process-gone` e `did-stop-loading` senza richiesta attiva.
- `TabIcon` non usa più titolo né hostname: icona con fade-in (`--duration-fast`, `--ease-swift`), spinner con 150ms di ritardo e globo Lucide `Globe` (`--label-2`, `--label-3` se unloaded). On error dell'immagine passa al globo.
- Sotto `prefers-reduced-motion` lo stato pending mostra il globo `--label-3` senza rotazione.
- Rimosso `.tab-favicon-fallback`.

## Files

- `src/shared/common/types.ts` (modified)
- `src/shared/renderer/ui/Icon.tsx` (modified)
- `src/features/tabs/main/manager.ts` (modified)
- `src/features/tabs/main/index.ts` (modified)
- `src/features/spaces/renderer/TabIcon.tsx` (modified)
- `src/app/renderer/sidebar/sidebar.css` (modified)
- `e2e/harness/server.ts` (modified)
- `e2e/tests/tabs.spec.ts` (modified)

## Verification

- `pnpm typecheck`, `pnpm lint`, `pnpm test` (40 passed), `pnpm build`, `pnpm e2e e2e/tests/tabs.spec.ts` (8 passed) sul Mac.
