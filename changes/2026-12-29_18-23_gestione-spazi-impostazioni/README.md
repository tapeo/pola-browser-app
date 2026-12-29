## Change

Nuova sezione Impostazioni › Spazi per creare, rinominare, cambiare emoji e profilo predefinito, riordinare ed eliminare gli spazi, con accesso dai menu dello spazio.

## Decisions

- `spaces.move { spaceId, beforeSpaceId }` con `moveSpace` pura in `state.ts`: l'ordine e' l'array `spaces`, niente migrazioni; `beforeSpaceId: null` appende.
- `spaces.create` accetta `activate?: boolean` (le impostazioni passano `false`); `spaces.create` e `spaces.rename` validano l'emoji con `isProfileEmoji`, non lo schema salvato.
- Emoji cambiata con `spaces.rename` con il nome attuale; il default per nuovi spazi usa `nextEmoji` di `profiles` (rimossa `SPACE_EMOJIS`).
- `deleteSpace` conferma su `BrowserWindow.getFocusedWindow() ?? getMainWindow()` e rilegge lo slice dopo il dialogo.
- `ViewState.windowCount` e `'spaces'` in `SECTIONS_WITH_DEEP_LINK`; con piu' finestre la sezione avvisa che modifica l'ultima usata.
- Menu di cambio spazio e menu contestuale hanno Gestisci spazi… (`shell.openSettings { section: 'spaces' }`).
- `SpacesSection` riusa `EmojiPicker`, `PROFILE_EMOJIS`, `nextEmoji`, `FormRow`, `PopUpButton`, `IconButton`, `Button`, `TextField` e `showEmojiPanel` esportato da `components.tsx` (condiviso con Profiles).
- Righe a 640 px in tedesco: la riga va a capo e i controlli scendono su una seconda linea; nome con ellipsis e menu profilo limitato al 25 percento, niente px grezzi (test no-raw-px).

## Files

- `src/features/spaces/main/state.ts`, `state.test.ts`, `index.ts` (modified)
- `src/features/spaces/renderer/SpacesSection.tsx` (created), `index.ts` (modified)
- `src/app/renderer/settings/Settings.tsx`, `settings.css` (modified)
- `src/shared/renderer/ui/components.tsx`, `src/shared/common/types.ts` (modified)
- `src/shared/common/i18n/catalog-main.ts`, `catalog-spaces.ts` (modified)
- `src/features/shell/main/index.ts` (modified)
- `e2e/tests/spaces-settings.spec.ts` (created), `e2e/tests/windows.spec.ts` (modified)
- `docs/features.md`, `docs/architecture.md` (modified)

## Verification

- Client: `pnpm typecheck`, `pnpm lint`, `pnpm build` passano.
- E2E: `spaces-settings.spec.ts` (2 test), `windows.spec.ts` (7 test) e `profiles.spec.ts` (9 test) passano.
- Unit: `pnpm test` passa tranne il fallimento noto e preesistente di `no-raw-px.test.ts` per i `0px` in `sidebar.css` (5 righe, non toccate).
