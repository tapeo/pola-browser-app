## Change

Dopo l'import da Safari, i tab senza favicon la recuperano in background dall'origin, così i segnalibri senza icona nella cache di Safari non restano col globo.

## Decisions

- La cache di Safari copre pochi segnalibri (nel profilo di prova 55 tab su 571); `loadSafariIcons` resta la fonte immediata.
- `importSpaces` restituisce anche `tabIds`; `safari-import` chiama `recoverImportedIcons(imported.tabIds)` senza bloccare l'import.
- `TabManager.recoverTabsIcons` raggruppa i tab senza icona per profilo e origin, risolve l'icona una volta per origin con `resolveIcon` (cache suggerimenti, `<link rel=icon>` dalla pagina, poi `/favicon.ico`) e la applica a tutti i tab del gruppo; massimo 6 origin in parallelo e nessuna sovrascrittura di icone già presenti.
- `recoverIcon` e il nuovo recupero condividono `resolveIcon`; la cancellazione per richieste stantie resta solo su `recoverIcon`.

## Files

- `src/features/tabs/main/manager.ts` (modified)
- `src/features/spaces/main/index.ts` (modified)
- `src/features/safari-import/main/index.ts` (modified)
- `docs/architecture.md` (modified)
- `README.md` (modified)

## Verification

- Sul Mac: `pnpm typecheck`, test mirati, `pnpm build`.
