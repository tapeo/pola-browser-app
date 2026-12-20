# Change

Selezione temi curata: via il vecchio Classic blue, temi in evidenza in alto, gli altri sotto "More themes" richiudibile, onboarding limitato alla selezione curata; Haze diventa il tema predefinito per le nuove installazioni al posto di Terminal Paper.

# Decisions

- Rimozione di `classic-blue`: il vecchio tema in stile social network anni 2000 era datato e ridondante. L'id resta riservato e mappa su `haze` in `RETIRED_THEME_IDS`, quindi chi lo aveva selezionato passa a Haze all'avvio. Dossier, Blueprint e Risograph restano: sono polarizzanti ma mostrano il CSS e stanno sotto "More themes"; candidati a un taglio successivo se non piacciono.
- Catalogo condiviso in `src/shared/common/themeCatalog.ts`: `FEATURED_THEME_IDS` (`haze`, `dusk`, `fjord`, `gallery`, `paper`, `terminal-paper`, `high-contrast`) e `MORE_THEME_IDS` (`graphite`, `plum`, `dossier`, `blueprint`, `risograph`), con helper di classificazione. L'ordine di `BUILTIN_SOURCES` e `BUILTIN_THEME_IDS` segue il catalogo.
- Impostazioni › Aspetto: la lista di ogni slot mostra System + featured, poi "Your themes" (se presenti) e sotto `<details>` "More themes (N)", chiuso di default ma aperto se il tema selezionato è tra i meno usati; contatore e stili con token. High contrast resta visibile tra i featured per accessibilità.
- Onboarding: `ThemeStep` filtra ai soli temi curati (`System`, featured, temi utente) più l'eventuale tema selezionato, evitando la griglia di tutti i built-in.
- Predefinito: `DEFAULT_THEME_ID` di `slots.ts` passa a `haze` per entrambi gli slot; Haze è il default delle nuove installazioni, Terminal Paper resta disponibile tra i featured.
- Documentazione: rimossi i testi di Classic blue e dei default, aggiornati `README.md` (dodici temi inclusi), `docs/themes.md`, `guide-template.md`, `docs/design.md` (rigenerato) e aspettative in `builtins.test.ts`, `contrast.test.ts`, `slots.test.ts`, `e2e/tests/themes.spec.ts`, `e2e/tests/onboarding.spec.ts`.
- Test nuovi: `src/shared/common/themeCatalog.test.ts` per il catalogo; `isOnboardingChoice` in `themeChoice.test.ts`; allineamento catalogo/built-in in `builtins.test.ts`.

# Files

- `src/features/themes/main/builtin/classic-blue.ts` (deleted)
- `src/features/themes/main/builtins.ts`, `tokens.ts`, `slots.ts`, `builtins.test.ts`, `contrast.test.ts`, `slots.test.ts`, `guide-template.md` (modified)
- `src/features/themes/renderer/ThemeSlotList.tsx` (modified)
- `src/shared/common/themeCatalog.ts`, `themeCatalog.test.ts` (created)
- `src/app/renderer/settings/settings.css` (modified)
- `src/features/onboarding/renderer/ThemeStep.tsx`, `themeChoice.ts`, `themeChoice.test.ts` (modified)
- `e2e/tests/themes.spec.ts`, `e2e/tests/onboarding.spec.ts` (modified)
- `docs/design.md`, `docs/themes.md`, `README.md` (modified)
- `changes/2026-12-20_12-40_selezione-temi-curata/README.md` (created)

# Verification

- Sul Mac: `pnpm typecheck`, `pnpm lint`, `pnpm test`, `pnpm build` verdi; e2e onboarding 8/8 e temi 3/3 passati.
