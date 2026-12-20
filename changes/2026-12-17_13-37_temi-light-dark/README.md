# Temi light e dark separati con modalità di applicazione

## Change

Separati i temi in due slot indipendenti (tema chiaro e tema scuro) con una modalità dell'app separata (`Match system`, `Always light`, `Always dark`), come in T3 Code; la scelta viene salvata nella slice `themes` v2 e le vecchie selezioni vengono migrate.

## Decisions

- **Modello**: `mode: 'system'|'light'|'dark'` guida `nativeTheme.themeSource` (e quindi `AppearanceState.dark`, `data-theme`, `prefers-color-scheme` dei tab, menu/dialoghi nativi); due slot `lightId`/`darkId` scelgono il tema in base alla modalità effettiva. "Sempre questo tema" = `Always light`/`Always dark` con il tema nello slot corrispondente; "solo light/dark" = `Match system` e lo slot.
- **Compatibilità tema/slot** (`supportsSlot`): `appearance: system` o uguale allo slot, oppure presenza di `variants[slot]`; System e temi in errore stanno in entrambi gli slot. Un tema non compatibile viene rifiutato con `Theme {id} does not support {slot} mode`; se perde supporto dopo una modifica lo slot ripiega su System con stato `unsupported`; file mancante -> stato `missing`.
- **`appearance` nel file tema** è la modalità primaria, non forza più l'app: `resolveTheme(theme, dark)` non forza più la modalità; `parse.ts` non scarta più la variante opposta e non emette più il warning; `swatchesFor` restituisce `[]` per slot non supportati; `schema.ts` aggiorna la descrizione di `appearance`.
- **Slice `themes` v2**: `{ mode, lightId, darkId, legacyId? }`, default `mode:'system'`, entrambi gli slot `system`. `migrateThemesSlice` v1→v2 mette `legacyId = old.activeId`; in `startThemes`, dopo `rescan()`, `legacySelection` mappa: system -> default; tema light -> `mode:'light'`, lightId=id; tema dark -> `mode:'dark'`, darkId=id; tema adattivo -> `mode:'system'`, entrambi id; mancante/errore -> `mode:'system'`, entrambi id (messaggio missing). Poi `legacyId` viene rimosso con `persistSelection()`.
- **Comandi**: nuovo `themes.setMode { mode }`; `themes.select { id, slot? }` con `slot` assegna quello slot e rifiuta errori/non compatibili, senza `slot` assegna il tema a tutti gli slot che supporta (mode invariata). `themes.create`: template adattivo assegnato a entrambi gli slot. `themes.duplicate`: la copia prende gli stessi slot occupati dalla sorgente; se non ne occupa nessuno, va in tutti gli slot che supporta.
- **UI Settings › Appearance**: `ThemeModeRow` con FormRow `Appearance` (PopUpButton Match system / Always light / Always dark), poi `ThemeSlotList` per `Light theme` e `Dark theme` (titolo, hint dipendente dalla modalità, messaggi missing/unsupported, radio `name="theme-light"`/`"theme-dark"`, swatch per slot; lista attenuata per lo slot non usato con modalità fissa; Edit/Duplicate per riga). `useThemeStyles` invariato.
- **Moduli**: `slots.ts` (pickSlotTheme, legacySelection, migrateThemesSlice), `summaries.ts` (buildSummaries con supports, swatches per slot, issue uniti dalle modalità supportate), `actions.ts` (file create/duplicate/open), `index.ts` restava a 414 righe ed è stato riportato a 438 totali (~395 effettive).
- **Test**: `slots.test.ts` nuovo; `parse.test`, `resolve.test`, `builtins.test` aggiornati per varianti/supports; `docs/themes.md`, `docs/architecture.md`, `README.md` aggiornati; e2e temi aggiornato con due slot, mode, rifiuto tema dark in slot light, switch di modalità, reset e create.
- **Docs**: modalità app e due slot, compatibilità e varianti, precedenza variabile aggiornata, elenco built-in con slot supportati (System/Graphite/Snapshot/High contrast/Fjord entrambi, Classic blue/Paper solo light, Dusk solo dark).

## Files

- `src/shared/common/types.ts` (modified)
- `src/features/themes/main/parse.ts` (modified)
- `src/features/themes/main/parse.test.ts` (modified)
- `src/features/themes/main/resolve.ts` (modified)
- `src/features/themes/main/resolve.test.ts` (modified)
- `src/features/themes/main/schema.ts` (modified)
- `src/features/themes/main/builtins.test.ts` (modified)
- `src/features/themes/main/index.ts` (modified)
- `src/features/themes/main/slots.ts` (created)
- `src/features/themes/main/slots.test.ts` (created)
- `src/features/themes/main/summaries.ts` (created)
- `src/features/themes/main/actions.ts` (created)
- `src/features/themes/renderer/ThemesSection.tsx` (modified)
- `src/features/themes/renderer/ThemeModeRow.tsx` (created)
- `src/features/themes/renderer/ThemeSlotList.tsx` (created)
- `src/app/renderer/settings/settings.css` (modified)
- `e2e/tests/themes.spec.ts` (modified)
- `docs/themes.md` (modified)
- `docs/architecture.md` (modified)
- `README.md` (modified)

## Verification

- Sul Mac: `tsc -p tsconfig.node.json --noEmit` e `tsconfig.web.json --noEmit` puliti; `pnpm exec vitest run src/features/themes` (66 passati, 10 file, 9 in slots.test); ESLint sui file toccati pulito; `node scripts/check-tokens.mjs` pulito; `pnpm build` riuscito; `playwright test -c e2e/playwright.config.ts e2e/tests/themes.spec.ts` (1 passato).
- Nota: lanciando per errore l'intera suite e2e (`pnpm e2e -- ...`) sono emersi 7 fallimenti in aree non toccate (`identity`, `suggestions`, alcuni test `features` drag/popup) su 35 passati; non indagati perché esterni a questo cambio.
- Prova manuale consigliata: con profilo v1 che aveva Classic blue attivo all'avvio deve risultare Always light con Classic blue in Light theme; con Match system cambiando aspetto macOS cambia lo slot applicato.
