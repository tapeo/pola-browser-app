## Change

L'ombra del popup «Salva password?», del menu degli account e del pannello New Tab era tagliata dai bordi della view (visibile con il tema Dune).

## Decisions

- Popup e menu usano `menu-shadow` invece di `panel-shadow`.
- L'inset dell'ombra resta stretto (16/40/56/40) perché la fascia trasparente intercetta i click sulla pagina.
- Gli ultimi 16 px della view sfumano a zero, così un tema con un'ombra più grande non mostra un taglio netto.
- Il pannello New Tab tiene `panel-shadow` e gli stessi margini, per non restringere la card nelle finestre piccole: sfumano gli ultimi 24 px della view.
- La maschera è la classe condivisa `ui-overlay-fade`; la distanza si imposta con `--overlay-fade`.

## Files

- `src/features/passwords/shared/bounds.ts` (modified)
- `src/features/passwords/shared/bounds.test.ts` (modified)
- `src/app/renderer/passwords/PasswordsOverlay.tsx` (modified)
- `src/app/renderer/passwords/passwords.css` (modified)
- `src/features/navigation/renderer/NewTabPanel.tsx` (modified)
- `src/shared/common/constants.ts` (modified)
- `src/shared/renderer/ui/ui.css` (modified)
- `docs/architecture.md` (modified)
