## Change

La modalità privata usa un token proprio, `--private`, invece di prendere in prestito `--profile-purple`. Nel pannello New tab il viola resta solo sul bordo e sull'icona dell'occhio barrato; testi e nota tornano neutri e la nota è più corta.

## Decisions

- Nuovo token colore `private` (gruppo `Controls`, descrizione "Private browsing accent"): default chiaro `var(--profile-purple)`, default scuro `#da8fff`, più leggibile sulle superfici scure (circa 4,2:1 sul grigio sidebar del tema System). Un tema può ridefinire `private` senza toccare `profile-purple`.
- CSS: `--private` su bordo del pannello New tab privato, icona del toggle privato, icona del badge New tab privato, badge privato della sidebar, icona dello slot profilo in UrlBar e badge privato della finestra Downloads. `--label-2` per la nota privata e per il testo del badge New tab; il testo del toggle attivo resta `--label`.
- New tab panel privato: rimossa l'etichetta `Private browsing`, già detta dal chip; nota accorciata in `Cleared when the last private tab closes` con le traduzioni in tutte le lingue.
- Test contrasti: aggiunta la regola su `private` (3:1, 4,5:1 in High contrast) e risoluzione dei default derivati, così i temi che non definiscono `private` ereditano il default del registro.
- Guide temi aggiornate e `tokens.generated.css` rigenerato.

## Files

- `src/features/themes/main/token-registry.ts`, `contrast.test.ts`, `guide-template.md` (modified)
- `src/app/renderer/newtab/newtab.css`, `src/app/renderer/sidebar/sidebar.css`, `src/app/renderer/downloads/downloads.css` (modified)
- `src/features/navigation/renderer/NewTabPanel.tsx` (modified)
- `src/shared/common/i18n/catalog-common.ts` (modified)
- `src/shared/renderer/ui/tokens.generated.css`, `docs/design.md`, `docs/themes.md` (modified)

## Verification

- `npx vitest run src/features/themes/main/tokens.test.ts src/features/themes/main/guide.test.ts src/features/themes/main/contrast.test.ts src/shared/common/i18n.test.ts`: passati.
- `pnpm typecheck`, `pnpm lint`, `node scripts/check-tokens.mjs`: passati per queste modifiche; i file toccati in parallelo da altre modifiche del checkout non sono inclusi.
- `pnpm test`: 151 file passati; `src/features/media/main/selection.test.ts` falliva per modifiche media non correlate in corso nel checkout.
