## Change

Apertura e chiusura delle cartelle in sidebar animata come Arc: il contenuto resta ancorato in basso mentre l'altezza del gruppo cresce o si riduce.

## Decisions

- Durata 200 ms, easing `cubic-bezier(0, 0, 0.58, 1)`, misurata sui frame di Arc.
- `FolderBody` usa Web Animations API, inverte l'animazione se lo stato cambia a metà e rispetta `prefers-reduced-motion`.
- Icona chiusa/aperta sovrapposte con transizione di opacità di 200 ms; `.folder-icon` usa `var(--icon-size-sm)`.

## Files

- `src/features/spaces/renderer/FolderBody.tsx` (created)
- `src/features/spaces/renderer/FolderItem.tsx` (modified)
- `src/app/renderer/sidebar/sidebar.css` (modified)

## Verification

`pnpm typecheck`, `pnpm build`, `pnpm test` (136 file, 864 test) sul Mac.
