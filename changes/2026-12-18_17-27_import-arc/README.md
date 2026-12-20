# Change

Aggiunta l'importazione da Arc: Settings › Import e la schermata di benvenuto leggono la sidebar di Arc (un profilo Arc alla volta) e aggiungono le sue spazi con tab pinnate e cartelle come nuove spazi Pola, e i Favorites come Essentials.

# Decisions

- Feature nuova `src/features/arc-import` (main/renderer/shared), dipendenze `spaces`, `profiles`, `shell`; `onboarding` aggiunge `arc-import` alle sue dipendenze. Comandi `arcImport.scan` e `arcImport.run` con `profileKey` opzionale (cartella del profilo Arc), categoria `Import`, scope `any`.
- Fonte: `~/Library/Application Support/Arc/StorableSidebar.json` (JSON semplice, tetto 32 MB) e nomi dei profili da `Arc/User Data/Local State` › `profile.info_cache` (tetto 16 MB, trim e massimo 60 caratteri; senza nome si usa la cartella). Solo macOS: altrove la scansione risponde `missing` senza leggere il disco. `ENOENT`/`ENOTDIR` dà `missing`, il resto (JSON non valido, file oltre il tetto, niente `sidebar.containers`) dà `failed`.
- Parser: primo oggetto di `sidebar.containers` con `spaces`; `items` e `spaces` sono liste piatte id/oggetto indicizzate per `id`; il contenitore `pinned` si cerca in `newContainerIDs` e poi `containerIDs` (etichetta come stringa o come oggetto con chiave `pinned`); il contenitore `unpinned` (Today) viene ignorato. Si percorrono i `childrenIds`: `data.tab` è una tab (`savedURL` solo http/https, senza userinfo, normalizzato; titolo = `title` dell'item, poi `savedTitle`, poi host), `data.list` è una cartella; ogni item è preso una volta sola (visited set), ricorsione ferma a 64 livelli, parser fermo a 5.000 tab. I preferiti vengono da `topAppsContainerIDs` (profilo seguito dall'id del contenitore, solo tab, cartelle ignorate). I profili si leggono da `{custom:{_0:{directoryBasename}}}`, `{custom:{directoryBasename}}` o altrimenti `Default`.
- Piano: le spazi Arc del profilo scelto diventano nuove spazi Pola (anche vuote) con emoji da `iconType.emoji_v2` o, in mancanza, dalla tabella `arc-icons.ts` (`construction`, `people`, `star`, `bulb`, `leaf`, `pizza`, `heart`, `planet`, `code`, `book`), fallback 🌐; conflitti di nome con `Name (Arc)`, `Name (Arc 2)` e così via. Le tab pinnate e le cartelle chiuse vanno nella loro space: cartelle fino a 5 livelli con le più profonde unite all'antenato di livello 5, cartelle vuote scartate, duplicati saltati per contenitore (radice della space, ogni cartella, Essentials), `rootOrder` per le tab in radice e `order` per le cartelle tra fratelli. I Favorites del profilo scelto diventano tab essential (space `null`), saltando gli URL già in Essentials. Tetto 2.000 tab (preferiti compresi, `truncated` conta il resto), `skipped` conta duplicati e tab con URL non validi (contatore dal parser per space/preferiti del profilo). Tutte le tab vanno nel profilo Pola predefinito, `favicon` vuota e favicon recuperate dopo l'import con `recoverImportedIcons`. Nessun import di Today, cronologia, password, cookie, estensioni.
- Testi (inglese, "Pola"): messaggi in `shared/messages.ts` (`ARC_NOT_FOUND`, `ARC_UNREADABLE`, `ARC_PROFILE_GONE`, `ARC_EMPTY`); `foundText`/`importedText` in `useArcImport.ts`; dialogo di conferma con conteggi, nota su Today non importati e tetto 2.000.
- UI: `ArcImportGroup` in `app/renderer/settings/ImportSection.tsx` tra Zen e Safari; riga Arc in `onboarding/renderer/ImportStep.tsx` tramite `ArcImportRow.tsx` (dropdown profilo solo con più di un profilo); nota dello step aggiornata a Zen Browser, Arc e Safari. `steps.test.ts` e `e2e/tests/onboarding.spec.ts` aggiornati.
- Registrazione in `src/app/main/features.ts` e `eslint.config.mjs` (FEATURES, FEATURE_DEPS, onboarding). README, `docs/architecture.md` aggiornati. Test con fixture JSON inventate, mai dati Arc reali.

# Files

- `src/features/arc-import/shared/types.ts` (created)
- `src/features/arc-import/shared/messages.ts` (created)
- `src/features/arc-import/main/arc-sidebar.ts` (created)
- `src/features/arc-import/main/arc-sidebar.test.ts` (created)
- `src/features/arc-import/main/arc-profiles.ts` (created)
- `src/features/arc-import/main/arc-profiles.test.ts` (created)
- `src/features/arc-import/main/arc-icons.ts` (created)
- `src/features/arc-import/main/arc-plan.ts` (created)
- `src/features/arc-import/main/arc-plan.test.ts` (created)
- `src/features/arc-import/main/index.ts` (created)
- `src/features/arc-import/renderer/useArcImport.ts` (created)
- `src/features/arc-import/renderer/useArcImport.test.ts` (created)
- `src/features/arc-import/renderer/ArcImportGroup.tsx` (created)
- `src/features/arc-import/renderer/index.ts` (created)
- `src/features/onboarding/renderer/ArcImportRow.tsx` (created)
- `src/features/onboarding/renderer/ImportStep.tsx` (modified)
- `src/features/onboarding/shared/steps.ts` (modified)
- `src/features/onboarding/shared/steps.test.ts` (modified)
- `src/app/renderer/settings/ImportSection.tsx` (modified)
- `src/app/main/features.ts` (modified)
- `eslint.config.mjs` (modified)
- `e2e/tests/onboarding.spec.ts` (modified)
- `docs/architecture.md` (modified)
- `README.md` (modified)
- `changes/2026-12-18_17-27_import-arc/README.md` (created)

# Verification

- Sul server: `pnpm vitest run src/features/arc-import` (4 file, 22 test), `pnpm test` (tutti verdi), `pnpm exec tsc -p tsconfig.web.json --noEmit`, `pnpm build` — verdi. `pnpm typecheck` e `pnpm lint` hanno solo errori preesistenti in `src/features/themes/main` (non toccati da questa modifica).
- Da verificare sul Mac con Arc installato e usato: `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm e2e -- onboarding`, e controllo manuale di Settings › Import con e senza dati Arc.
