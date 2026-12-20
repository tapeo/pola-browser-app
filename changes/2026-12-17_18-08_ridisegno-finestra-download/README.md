## Change

La finestra Downloads passa a una griglia unica da 16px, sezioni per giorno in card come Settings, righe allineate con stati distinti, azioni contestuali e un empty state centrato; corregge anche il nome della cartella nei metadati (prima ripeteva il nome del file).

## Decisions

- Header 52px `padding: 0 var(--space-8) 0 84px` (semafori), contenuto `padding: var(--space-8) var(--space-8) var(--space-10)` e scroll, footer 40px `padding: 0 var(--space-8)`; rimossi gli 84px dal footer.
- Sezioni `In progress` (progressing + paused, in cima) e `Today`, `Yesterday`, `Earlier` per i terminati, in base al giorno locale di `endedAt ?? startedAt`; vuote omesse, dentro card `.downloads-group` (bordo hairline, `--radius-lg`, `--fill-4`) con `SectionHeader`.
- `folderNameFromPath` ora restituisce la cartella genitore di un path file (`/file.txt` → `/`, `file.txt` → `''`); nuovo `dirPathFromFilePath`. La finestra mostra la cartella solo se diversa da `downloadDir` (confronto senza distinzione di maiuscole, separatori finali ignorati). `DownloadBar` eredita il fix.
- `downloadModel.ts` contiene le funzioni pure testabili (`groupDownloads`, `summaryText`, `sourceHost`, `customFolderLabel`, `formatDownloadTime`, `downloadMetaParts`); locale di default `'en-US'`, `now` sempre iniettabile. Anche i paused mostrano l'host se presente.
- `ProgressBar` estesa con `paused`, `indeterminate` e `label` più attributi ARIA; barra indeterminata animata con fallback statico centrato sotto `prefers-reduced-motion: reduce` (il reset globale azzera la durata ma non la trasformazione iniziale).
- Riga: nome `<button class="download-name is-openable">` solo se `completed`, `<span>` negli altri stati; `profile-badge` solo con più profili; icona fallback in tile `--fill-3`; azioni differenziate per stato con `stopPropagation` su click e doppio click per non aprire il file per errore.
- Azioni: progressing `Pause` + `Cancel download`, paused `Resume` + `Cancel download`, completed `Show in Finder` (opacità 0.65 a riposo) + `Remove from list` nascosto fin quando la riga non è hover/focus-within, cancelled/interrupted solo `Remove from list`. `opacity` (non `display: none`) per restare raggiungibili da tastiera.
- `Clear list` nascosto con lista vuota, disabilitato senza terminati; `[data-region='downloads-toolbar'|'downloads-content'|'downloads-footer']` ora hook stabili documentati in `docs/themes.md`.
- Selettori e testi vincolati dagli E2E invariati: `[data-testid="download-row"]`, `.download-name`, `Clear list`, `.downloads-footer-path` con `Saving to`, `.downloads-empty-title` con `No downloads`.
- Screenshot (`e2e/screenshots.mjs`) e `pnpm e2e` non rigenerati qui (richiedono il Mac).

## Files

- `src/shared/common/format.ts` (modified)
- `src/shared/common/format.test.ts` (created)
- `src/shared/renderer/ui/components.tsx` (modified)
- `src/shared/renderer/ui/ui.css` (modified)
- `src/features/downloads/renderer/downloadModel.ts` (created)
- `src/features/downloads/renderer/downloadModel.test.ts` (created)
- `src/features/downloads/renderer/downloadItem.tsx` (modified)
- `src/features/downloads/renderer/DownloadsWindow.tsx` (modified)
- `src/app/renderer/downloads/downloads.css` (modified)
- `docs/themes.md` (modified)
- `e2e/tests/profiles.spec.ts` (modified)
- `changes/2026-12-17_18-08_ridisegno-finestra-download/README.md` (created)

## Verification

- `pnpm test` (379 test), `pnpm typecheck`, `pnpm lint` (license + check-tokens), `pnpm build`: tutti verdi.
- `pnpm e2e` e `node e2e/screenshots.mjs`: da eseguire sul Mac.
