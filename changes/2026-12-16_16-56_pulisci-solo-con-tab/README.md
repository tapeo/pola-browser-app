## Change

Il pulsante Pulisci e la voce di menu contestuale Pulisci tab normali appaiono solo se lo spazio ha tab normali.

## Decisions

- Il pulsante in `Sidebar` si basa su `regular.length > 0` (stessa lista renderizzata).
- La voce di menu usa `hasRegularTabs` filtrando anche i tab con record in `tabs`, così sparisce il separatore adiacente quando la voce manca.

## Files

- `src/features/spaces/renderer/SpaceTree.tsx` (modified)
- `src/features/spaces/main/index.ts` (modified)
