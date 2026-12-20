## Change

Onboarding › Add extensions consiglia anche l'estensione ufficiale Apple "iCloud Passwords" (`pejdijmoenmkgeppbflobdenhhabjlaj`) dal Chrome Web Store, semplice installazione come le altre quattro; nessuna integrazione nativa.

## Decisions

- Aggiunta quinta voce in `RECOMMENDED_EXTENSIONS` dopo Bitwarden: nome `iCloud Passwords`, descrizione `Fills passwords saved in iCloud Keychain`.
- Nessun supporto Native Messaging o altro codice: l'estensione si installa dal Chrome Web Store come le altre e resta valido il limite noto in README (native messaging non supportato da `electron-chrome-extensions`), quindi l'estensione potrebbe non funzionare finché quel layer non viene sistemato.
- Conteggi aggiornati a cinque in test unitario, e2e onboarding, README e `docs/architecture.md`.

## Files

- `src/features/onboarding/shared/recommendedExtensions.ts` (modified)
- `src/features/onboarding/shared/steps.test.ts` (modified)
- `e2e/tests/onboarding.spec.ts` (modified)
- `README.md` (modified)
- `docs/architecture.md` (modified)

## Verification

- `npx vitest run src/features/onboarding`: 6 file, 23 test passati.
