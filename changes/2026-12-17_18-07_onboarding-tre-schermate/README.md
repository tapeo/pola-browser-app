## Change

L'onboarding del primo avvio diventa una finestra di tre schermate facoltative, una per importare i dati da Zen Browser, una per scegliere il tema e l'ultima per impostare Nido come browser predefinito, al posto del tour a cinque passi con miniatura della sidebar e scorciatoie.

## Decisions

- Ordine dei passi in `src/features/onboarding/shared/steps.ts`: `import`, `theme`, `default-browser`; `WELCOME_STEP_COUNT = 3`. `OnboardingStep` ha `{ id, title, body, note }`; spariscono `highlight`, `hints`, `SidebarSketch`, `KeyHint` e i relativi CSS. Finestra e dimensione restano 560×600, titolo `Welcome to Nido`.
- Layout a tre fasce: banda alta `--chrome-bg` con drag di 38px, contatore `.welcome-counter`, titolo `.welcome-title`, testo `.welcome-body`; contenuto scorrevole su `--window-bg` separato da hairline; nota caption in `--label-2`; footer fisso. L'unico `.ui-button-primary` della finestra è quello del footer (`Continue` / `Start browsing`) perché l'E2E lo clicca; i bottoni dentro il contenuto sono di variante normale.
- Passi facoltativi: `Skip setup` (plain, solo sui passi 1 e 2) chiude con `skipped`, `Back` torna indietro, `Start browsing` chiude con `completed` e chiama `navigation.showStartSurface`. Escape chiude con `completed` sull'ultimo passo e `skipped` sugli altri; niente ArrowLeft/ArrowRight globali, le frecce restano alla griglia radio nativa. Il rosso e l'uscita dall'app restano come prima (rosso = `skipped` salvo uscita, uscita lascia `pending`).
- `onboarding.close` prende solo `{ outcome }`: rimossi `next: 'settings'`, `pendingNext` e l'import di `openSettings`. Titoli dei comandi: `Show welcome` e `Close welcome`; riga in Settings › General: label `Welcome`, bottone `Show welcome`. Slice `onboarding` invariato (versione 1 compresa); utenti preesistenti restano `preexisting`.
- Passo Import: usa il nuovo hook `useZenImport` estratto da `ZenImportSection` (stato, scan, run, cambio profilo, `foundText`, `importedText`); lo scan parte al mount, più profili mostrano la riga `Profile`. Stati: scanning (`Looking for Zen Browser data...`, nessun controllo), trovato (`Found N, N, N.`, bottone `Import` disabilitato mentre `busy`), importato (testo di `importedText` e valore `Imported`), non trovato/errore (messaggio in `--profile-red`, bottone `Check again`). Si tiene il dialog nativo di conferma di `zenImport.run`. Il passo riguarda solo Zen: la nota lo dice e rimanda a Settings › Import.
- Passo Theme: griglia a 4 colonne con tutti i temi della view tranne `status === 'error'` (System incluso); radio nativi `name="welcome-theme"` con `value=id` dentro `role="radiogroup"` `aria-label="Theme"`, etichetta nascosta e scheda cliccabile. Selezione = `resolvedId`; un click invoca `themes.select { id }` senza slot e, solo se riesce, `themes.setMode` con il modo di `modeForTheme` (chiaro+scuro → `system`, solo chiaro → `light`, solo scuro → `dark`). Didascalie `themeCaption`: `Matches macOS`, `Light and dark`, `Light only`, `Dark only`; anteprime da `previewSwatches` (slot corrente, fallback all'altro) con token neutri `--fill-2`, `--fill-4`, `--label-2`, `--label-3` per System e swatches vuoti.
- Passo Default browser: usa il nuovo hook `useDefaultBrowser` e `subtitleFor` estratti da `DefaultBrowserRow` (refresh al focus, attesa del dialog macOS, errore); riga `Default browser` con bottone `Make default` disabilitato fuori da `state === 'other'` e `Nido` come valore quando è già predefinito. In dev o fuori da Applications il bottone resta disabilitato con il sottotitolo esplicativo.
- Grafo ESLint e `docs/architecture.md`: `onboarding` dipende da `shell`, `navigation`, `zen-import`, `default-browser` (non più `keybindings`). `zen-import/renderer/index.ts` esporta `useZenImport`, `foundText`, `importedText`; `default-browser/renderer/index.ts` esporta `useDefaultBrowser`, `subtitleFor`, `INITIAL_DEFAULT_BROWSER_STATUS`.
- Copy tutta in inglese, sentence case, senza em dash; `steps.test.ts` verifica 3 passi in ordine, ids unici, niente dash, sentence case, note sui passi 1 e 2; `themeChoice.test.ts` copre didascalie, modi, esclusione errori e fallback swatches. E2E `onboarding.spec.ts` riscritto: 3 passi e completamento, scelta tema (`graphite` → `system`, `paper` → `light`), `Skip setup`, quit, preexisting, replay con Escape (resta `completed`), niente flag; il vecchio test `Open settings` è rimosso.
- Dimensione 560×600 verificata con screenshot dei 3 passi in chiaro e scuro sul client: nessun taglio, l'altezza 640 non serve.

## Files

- `src/features/onboarding/shared/types.ts`, `src/features/onboarding/shared/steps.ts`, `src/features/onboarding/shared/steps.test.ts` (modified)
- `src/features/onboarding/renderer/WelcomeTour.tsx` (modified)
- `src/features/onboarding/renderer/ImportStep.tsx`, `ThemeStep.tsx`, `DefaultBrowserStep.tsx`, `themeChoice.ts`, `themeChoice.test.ts` (created)
- `src/features/onboarding/renderer/onboarding.css`, `WelcomeTourRow.tsx` (modified)
- `src/features/onboarding/renderer/KeyHint.tsx`, `SidebarSketch.tsx` (deleted)
- `src/features/onboarding/main/index.ts` (modified)
- `src/features/zen-import/renderer/useZenImport.ts` (created), `ZenImportSection.tsx`, `index.ts` (modified)
- `src/features/default-browser/renderer/useDefaultBrowser.ts` (created), `DefaultBrowserRow.tsx`, `index.ts` (modified)
- `eslint.config.mjs`, `docs/architecture.md`, `README.md` (modified)
- `e2e/tests/onboarding.spec.ts` (modified)
- `changes/2026-12-17_18-07_onboarding-tre-schermate/README.md` (created)

## Verification

- Sul client: `pnpm typecheck`, `pnpm lint`, `pnpm test` (348 test), `pnpm build` e `pnpm exec playwright test -c e2e/playwright.config.ts tests/onboarding.spec.ts` (7 test).
