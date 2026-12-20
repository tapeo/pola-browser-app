## Change

L'import da Safari porta anche le favicon salvate nella cache di Safari, così le schede pinnate non restano col globo finché non vengono aperte.

## Decisions

- `safari-import/main/safari-icons.ts` legge `~/Library/Safari/Favicon Cache/favicons.db` con `node:sqlite` in sola lettura (verificato su Electron 45, Node 24) e i file in `Favicon Cache/favicons`, chiamati con l'MD5 maiuscolo di `icon_info.uuid`.
- Le icone sono ICO (o PNG): `icoToPng` ora sta in `src/shared/main/ico.ts` perché `safari-import` non può importare `tabs`; l'icona diventa `data:image/png;base64,...` e viene scartata oltre 64 KB, come nello import da Zen.
- Abbinamento: URL canonico esatto di `page_url` e, se manca, l'origin della pagina; `page_url` con timestamp più recente vince. Cache assente, illeggibile o malformata lascia le favicon vuote senza bloccare l'import.
- Il limite resta `MAX_BOOKMARKS` 2000; le schede già importate senza icona si aggiornano con «Reload icon».

## Files

- `src/features/safari-import/main/safari-icons.ts` (created)
- `src/features/safari-import/main/safari-icons.test.ts` (created)
- `src/features/safari-import/main/safari-plan.ts` (modified)
- `src/features/safari-import/main/safari-plan.test.ts` (modified)
- `src/features/safari-import/main/index.ts` (modified)
- `src/shared/main/ico.ts` (created)
- `src/shared/main/ico.test.ts` (created)
- `src/features/tabs/main/favicon.ts` (modified)
- `src/features/tabs/main/ico.ts` (deleted)
- `src/features/tabs/main/ico.test.ts` (deleted)
- `docs/architecture.md` (modified)
- `README.md` (modified)

## Verification

- Sul Mac: `pnpm typecheck` pulito, `pnpm build` riuscita, test mirati `safari-import`, `shared/main/ico` e `tabs/main` (43 passati) e `eslint` sui file toccati pulito.
- `pnpm lint` e `pnpm test` completi falliscono solo su file di `sync` non toccati (2 errori unused vars, 5 test Drive/engine).
