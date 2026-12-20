## Change

L'import Zen conserva ordine e gerarchia delle cartelle e l'ordine misto di cartelle e tab pinnate alla radice.

## Decisions

- Le cartelle restano annidate; un genitore senza tab proprie si tiene se il sottoalbero ne contiene.
- `SpacesImportFolder` ha `parent` e `order`; `SpacesImportTab` ha `rootOrder`.
- Oltre 5 livelli la cartella viene assorbita dal quinto antenato; cicli e figlie di altro spazio diventano radice.
- Ordine tab da `session.tabs`; `prevSiblingInfo` non letto.

## Files

- `src/features/zen-import/main/zen-plan.ts` (modified)
- `src/shared/common/types.ts` (modified)
- `src/features/zen-import/main/zen-plan.test.ts` (modified)
- `src/features/spaces/main/import-plan.ts` (modified)
