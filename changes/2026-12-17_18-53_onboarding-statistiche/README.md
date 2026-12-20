## Change

L'ultima schermata dell'onboarding mostra sotto la riga del browser predefinito un'anteprima delle statistiche con dati di esempio: tre riquadri Time, Sites e Visits, sette barre giornaliere e tre siti principali su `example.com`, con il badge "Sample data".

## Decisions

- L'anteprima sta nel quarto passo (`default-browser`) sotto `DefaultBrowserStep`, non in un passo nuovo; titolo e corpo del passo restano invariati. Nota del passo: `Time and visits per site are kept only on this Mac. You can see them or turn them off in Settings › Statistics.`
- Dati statici in `src/features/onboarding/shared/sampleStats.ts`: minuti giornalieri `[62, 95, 48, 120, 84, 35, 71]` (totale `8h 35m`, media `1h 13m`), 14 siti, 236 visite; top sites `mail.example.com` 2h 10m 64 visite, `docs.example.com` 1h 45m 31 visite, `news.example.com` 55m 18 visite. Iniziali al posto dei favicon, nessun brand reale.
- Nessuna chiamata IPC: l'anteprima ignora `view.settings.statisticsEnabled` e non si importa `statistics` (nessun nuovo edge nel grafo). L'anteprima non è interattiva (nessun pulsante, campo o tabindex); le barre sono `aria-hidden`, il contenitore è `section aria-label="Sample statistics"`.
- `formatDuration` e `formatVisits` ora stanno in `src/shared/common/format.ts`; `StatisticsSection` li importa da lì e non esiste più `app/renderer/settings/formatDuration.ts`.
- Stili dedicati `welcome-stats-*` in `onboarding.css`, stessi token di `stats-*` ma più compatti; nessun riuso di `settings.css`.

## Files

- `src/shared/common/format.ts`, `format.test.ts` (modified)
- `src/app/renderer/settings/formatDuration.ts`, `formatDuration.test.ts` (deleted)
- `src/app/renderer/settings/StatisticsSection.tsx` (modified)
- `src/features/onboarding/shared/sampleStats.ts`, `sampleStats.test.ts` (created)
- `src/features/onboarding/shared/steps.ts`, `steps.test.ts` (modified)
- `src/features/onboarding/renderer/StatsPreview.tsx` (created)
- `src/features/onboarding/renderer/DefaultBrowserStep.tsx`, `onboarding.css` (modified)
- `e2e/tests/onboarding.spec.ts` (modified)
- `docs/architecture.md`, `README.md` (modified)
- `changes/2026-12-17_18-53_onboarding-statistiche/README.md` (created)

## Verification

- Sul client: `pnpm typecheck`, `pnpm lint`, `pnpm test`, `pnpm build` e `pnpm exec playwright test -c e2e/playwright.config.ts tests/onboarding.spec.ts`.
