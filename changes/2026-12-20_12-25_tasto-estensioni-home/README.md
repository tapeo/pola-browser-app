## Change

Il tasto Extensions nella sidebar non è più disabilitato o muto nella home: senza tab attiva, o senza azioni da mostrare, apre Settings › Extensions.

## Decisions

- `opensMenu` vale solo con azioni presenti e una tab attiva con WebContents.
- Se `opensMenu` è falso il tasto resta cliccabile e invoca `shell.openSettings` con `section: 'extensions'`.
- Con azioni e tab attiva il comportamento resta il pop-over esistente.

## Files

- `src/features/extensions/renderer/ExtensionsMenu.tsx` (modified)

## Verification

- Da eseguire sul Mac: `pnpm typecheck`, `pnpm lint`.
