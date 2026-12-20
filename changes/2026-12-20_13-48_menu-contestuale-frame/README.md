# Change

Nel menu contestuale di un iframe ora compaiono `Open frame in new tab`, `Copy frame address` e, per frame http/https/file, `View frame source`, come in Chrome.

# Decisions

- Electron non offre il menu nativo di Chromium (`context-menu` passa solo i `ContextMenuParams`), quindi le voci frame si costruiscono in `showPageContextMenu` come le altre.
- Il click è considerato in un subframe quando `params.frame.parent` è valorizzato, con fallback su `params.frameURL` diverso da `params.pageURL`.
- L'URL del frame viene da `params.frame.url` se disponibile, altrimenti da `params.frameURL`; si aggiungono voci solo con schema ammesso da `hasAllowedScheme`.
- `Open frame in new tab` e `View frame source` passano da `openUrlHandler`, quindi aprono una nuova tab nello spazio/profilo attivo.

# Files

- `src/features/tabs/main/manager.ts` (modified)
- `changes/2026-12-20_13-48_menu-contestuale-frame/README.md` (created)
