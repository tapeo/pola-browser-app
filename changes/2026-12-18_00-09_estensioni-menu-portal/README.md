## Change

Il tasto Extensions torna ad aprire il pop-over delle azioni: il menu viene montato in un portal su `document.body` invece che dentro `.sidebar`.

## Decisions

- `.sidebar` ha `transform: translate3d(...)` per l'animazione drawer, quindi è il containing block dei figli `position: fixed` e li clippa con `overflow: hidden`; il pop-over con coordinate viewport finiva fuori dalla sidebar. Non appoggiarsi a `position: fixed` dentro `.sidebar` senza portal.
- `ExtensionsPopover` va in `createPortal(..., document.body)`; listener, ref e chiusura su mousedown esterno restano invariati.

## Files

- `src/features/extensions/renderer/ExtensionsMenu.tsx` (modified)
- `changes/2026-12-18_00-09_estensioni-menu-portal/README.md` (created)

## Verification

- Non eseguiti typecheck, lint, test ed e2e in attesa di conferma.
