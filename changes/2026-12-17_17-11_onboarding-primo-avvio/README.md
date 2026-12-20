## Change

Al primo avvio Nido apre una finestra "Welcome to Nido" in cinque passi che presenta sidebar, pannello del nuovo tab, tab pinnate, spazi e profili e le impostazioni, con i tasti letti dalle scorciatoie correnti.

## Decisions

- La finestra è un window ausiliario (`shell.createAuxiliaryWindow('welcome', …)`, `app/renderer/welcome`), figlio della finestra principale, fisso 560×600, centrato sull'area del tab da `welcomeBounds`; niente overlay nel renderer della sidebar né WebContentsView, per non litigare con il pannello del nuovo tab.
- Stato persistente nello slice `onboarding` (`status`: `pending`, `completed`, `skipped`, `preexisting`; `updatedAt`). `Store.isRestored(name)` distingue dati caricati da disco dai default: se lo slice `onboarding` non è stato ripristinato ma `spaces` sì, l'utente è `preexisting` e il tour non si apre da solo.
- `startOnboarding` è l'ultima feature in `features.ts` e apre solo con status `pending` dopo la prima `show` della finestra principale; in E2E serve `NIDO_E2E_ONBOARDING=1` (`LaunchOptions.onboarding`), altrimenti nessuno spec esistente vede la finestra.
- `onboarding.close` registra l'esito (`skipped` non declassa `completed`); chiudere con il semaforo rosso registra `skipped` salvo che l'app stia uscendo (`isMainWindowClosing`), così uscire con il tour aperto lo ripropone al lancio dopo.
- Alla chiusura, tranne quando `next` è `settings`, `navigation.showStartSurface` riapre il pannello del nuovo tab o riattiva il tab attivo solo dopo che la finestra principale ha ripreso focus (fallback a 300 ms per la modalità background). Non usare `tabs.new`, che fa toggle.
- I tasti nei suggerimenti vengono da `displayKey` su `view.keybindings.commands`; se un comando è disabilitato o senza tasti la riga sparisce. I titoli e i corpi sono in `onboarding/shared/steps.ts`, English, sentence case, senza em dash.
- Il tour si riapre da Settings › General (`WelcomeTourRow`) e dal menu Nido (`onboarding.open`).
- La miniatura della sidebar è solo div con token (`--fill-*`, `--accent`, `--separator`, `--window-bg`), nessun hex.

## Files

- `src/features/onboarding/` (created): `shared/types.ts`, `shared/steps.ts`, `shared/steps.test.ts`, `main/index.ts`, `main/status.ts`, `main/status.test.ts`, `main/bounds.ts`, `main/bounds.test.ts`, `renderer/{index.ts,WelcomeTour.tsx,SidebarSketch.tsx,KeyHint.tsx,WelcomeTourRow.tsx,onboarding.css}`
- `src/app/renderer/welcome/` (created): `index.html`, `main.tsx`, `Welcome.tsx`, `welcome.css`
- `src/shared/main/store.ts` (modified): `isRestored`
- `src/shared/main/store.test.ts` (modified)
- `src/shared/common/types.ts` (modified): `OnboardingView`, `ViewState.onboarding`
- `src/features/shell/main/index.ts` (modified): `welcome` page, `fixed` e `parent` in `createAuxiliaryWindow`
- `src/features/navigation/main/index.ts` (modified): `showStartSurface`
- `src/features/keybindings/main/index.ts` (modified): voce menu `onboarding.open`
- `src/app/main/features.ts`, `eslint.config.mjs`, `electron.vite.config.ts` (modified)
- `src/app/renderer/settings/Settings.tsx` (modified): riga `WelcomeTourRow` in General
- `e2e/harness/app.ts` (modified), `e2e/tests/onboarding.spec.ts` (created)
- `docs/architecture.md`, `README.md` (modified)

## Verification

- `pnpm typecheck`, `pnpm lint`, `pnpm test`, `pnpm build` e `pnpm e2e` sul client.
