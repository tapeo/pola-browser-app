## Change

L'import da Chrome non importava nessuna icona: la query su `favicon_bitmaps` selezionava `last_updated` e falliva in silenzio.

## Decisions

- Le date di Chrome (microsecondi dal 1601) superano l'intero sicuro di JavaScript: `node:sqlite` lancia un errore se la colonna è in `SELECT`. Usarle solo in `ORDER BY` / `WHERE`.
- I segnalibri dell'account Google (`AccountBookmarks`) non vengono gestiti.

## Files

- `src/features/chrome-import/main/chrome-icons.ts` (modified)
- `src/features/chrome-import/main/chrome-icons.test.ts` (modified)
