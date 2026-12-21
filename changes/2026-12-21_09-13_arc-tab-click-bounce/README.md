## Change

Click su tab e pulsanti con leggero bounce come Arc, al posto del solo cambio di stato immediato.

## Decisions

- Bounce misurato sui frame di Arc: scala 1 → 0,99 → 1 in 200 ms con `ease-in-out` e plateau centrale; nessuno scale/bounce oltre l'1%.
- `playClickBounce()` usa Web Animations API, annulla il bounce precedente sullo stesso elemento e rispetta `prefers-reduced-motion`.
- Applicato a `TabRow`, `Button`, `IconButton`, `Chip` e ai pulsanti spazio/crea in `SpacesFooter`.

## Files

- `src/shared/renderer/ui/clickBounce.ts` (created)
- `src/shared/renderer/ui/components.tsx` (modified)
- `src/features/spaces/renderer/TabRow.tsx` (modified)
- `src/features/spaces/renderer/SpacesFooter.tsx` (modified)

## Verification

`pnpm typecheck`, eslint sui file toccati, `pnpm build`, `pnpm test` (136 file, 864 test) sul Mac.
