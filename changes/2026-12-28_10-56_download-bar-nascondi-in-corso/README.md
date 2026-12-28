## Change

La X nella barra dei download ora nasconde anche i download in corso: il download continua, il tasto in basso a sinistra resta l'unico accesso per annullare.

## Decisions

- `hiddenActive` è separato da `dismissed`: vale per `progressing`, `paused` e `completed`, ma non per `interrupted`, così un download nascosto che fallisce riappare con «Download non riuscito».
- La X nasconde tutti i download attivi visibili in quel momento; un nuovo download riappare da solo.
- Durante lo scaricamento lo stato mostra solo «ricevuti di totali» (o i ricevuti), senza la cartella; il percorso completo resta nel tooltip. Lo stato in pausa tiene la cartella.
- La X usa l'etichetta «Nascondi, il download continua» (`Hide, the download continues`) in `catalog-downloads.ts`.

## Files

- `src/features/downloads/renderer/DownloadBar.tsx` (modified)
- `src/shared/common/i18n/catalog-downloads.ts` (modified)
- `e2e/harness/server.ts` (modified)
- `e2e/tests/download-button.spec.ts` (modified)

## Verification

- `pnpm typecheck`, `pnpm vitest run src/features/downloads src/shared/common/i18n`, eslint sui file modificati e `download-button.spec.ts` (4 test) passati sul client.
