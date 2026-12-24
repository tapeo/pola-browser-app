## Change

Si possono rimuovere i temi creati, duplicati e importati da Impostazioni › Aspetto; il file va nel Cestino dopo una conferma.

## Decisions

- Sistema e i temi integrati non si rimuovono. Gli slot che usavano il tema rimosso passano a Sistema.
- Con `POLA_E2E=1` il file è cancellato, non spostato nel Cestino.
- I temi utente in errore hanno una scheda sotto quella corrente, altrimenti non sarebbero raggiungibili.
- Il download di Cloud sync sposta in `themes.pre-sync/` i temi locali validi assenti dalla copia remota, per non far ricomparire quelli rimossi.

## Files

- `src/features/themes/main/{remove.ts,actions.ts,commands.ts,index.ts,slots.ts,link-request.ts,guide-template.md}`
- `src/features/themes/renderer/{ThemeDetails.tsx,ThemePicker.tsx}`
- `src/features/sync/main/apply.ts`
- `src/app/renderer/settings/settings.css`
- `src/shared/common/i18n/{catalog-main.ts,catalog-themes.ts}`
- `docs/{themes.md,design.md,features.md}`
