## Change

L'unload di un tab pinnato o essenziale dopo una navigazione su un altro sito restituisce la favicon originale del `pinnedUrl` invece di mostrare il globo finché il tab non viene riattivato.

## Decisions

- Nuovo campo persistito `pinnedFavicon` nel record tab (`pinnedFavicon: z.string().default('')` per leggere i record salvati senza il campo).
- `TabManager` lo aggiorna quando arriva una favicon mentre `url === pinnedUrl`; `moveTab` lo copia da `favicon` quando assegna `pinnedUrl` e lo azzera tornando regular; `reopenClosed` e l'import lo riportano.
- `pinnedResetPatch` usa `pinnedFavicon` quando l'URL corrente non è il `pinnedUrl`; al `pinnedUrl` tiene la favicon corrente con fallback su `pinnedFavicon`. Record vecchi senza `pinnedFavicon` restano con la regola precedente (favicon tenuta solo se l'origin coincide).

## Files

- `src/shared/common/types.ts` (modified)
- `src/features/tabs/main/state.ts` (modified)
- `src/features/tabs/main/manager.ts` (modified)
- `src/features/spaces/main/state.ts` (modified)
- `src/features/spaces/main/state.test.ts` (modified)
- `src/features/spaces/main/index.ts` (modified)
- `e2e/tests/tabs.spec.ts` (modified)
- `docs/architecture.md` (modified)
