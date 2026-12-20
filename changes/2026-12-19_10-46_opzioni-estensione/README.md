## Change

Accesso esplicito alla pagina opzioni delle singole estensioni da Impostazioni › Extensions e dal menu delle estensioni.

## Decisions

- `ExtensionInfo.hasOptions` è calcolato leggendo `options_ui.page` / `options_page` dal manifest; niente pulsante se l'estensione non ha una pagina opzioni.
- Comando `extensions.openOptions`: valida che l'URL resti su `chrome-extension://<id>/`, richiede l'estensione accesa nel profilo, la carica se serve e apre un tab nel profilo attivo.
- In Impostazioni il pulsante Options è disabilitato se l'estensione è off/error nel profilo attivo; nel popover c'è anche l'icona ingranaggio (→ da tastiera per raggiungerla).

## Files

- `src/shared/common/types.ts` (modified)
- `src/features/extensions/main/registry.ts` (modified)
- `src/features/extensions/main/registry.test.ts` (modified)
- `src/features/extensions/main/index.ts` (modified)
- `src/features/extensions/renderer/ExtensionsMenu.tsx` (modified)
- `src/features/extensions/renderer/actionsStore.test.ts` (modified)
- `src/app/renderer/settings/ExtensionsSection.tsx` (modified)
- `src/app/renderer/sidebar/sidebar.css` (modified)

## Verification

- `pnpm typecheck`, `pnpm lint`, `pnpm test` verdi.
