## Change

Nel report benchmark il valore migliore di ogni riga è sempre in grassetto, anche quando gli intervalli bootstrap si sovrappongono.

## Decisions

- Il grassetto indica il miglior mediano per riga (tempo e memoria più bassi, score e frame rate più alti).
- Gli intervalli bootstrap restano nel tooltip e nei dati grezzi; la sovrapposizione viene indicata come tie statistico senza togliere il grassetto.
- Il report rigenerato da un `results.json` esistente applica la nuova regola senza rieseguire i benchmark.

## Files

- `bench/report/metrics.mjs` (modified)
- `bench/report.mjs` (modified)
- `bench/README.md` (modified)

## Verification

- `node --check` su `bench/report/metrics.mjs` e `bench/report.mjs`.
- Rigenerato un report di prova da `results.json` esistente e verificato che tutti i migliori mediani siano in grassetto.
