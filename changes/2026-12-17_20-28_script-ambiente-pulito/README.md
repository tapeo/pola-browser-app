## Change

Aggiunto `scripts/clean-app.mjs` (`pnpm clean:app`) per aprire una copia isolata di Nido con una cartella dati separata, così si prova l'app da zero senza toccare `/Applications/Nido.app` né `~/Library/Application Support/Nido`.

## Decisions

- La copia dell'app e il profilo pulito vivono in `~/Library/Application Support/Nido Clean/` (`Nido.app` e `profile`): non toccare quella cartella altrove.
- Il lancio usa `open -n --env NIDO_USER_DATA=<profile>` con la copia isolata. `NIDO_USER_DATA` è già letto in `src/app/main/index.ts` prima del lock di istanza singola.
- Senza `--keep` il profilo `Nido Clean/profile` viene azzerato a ogni avvio (onboarding da zero); con `--keep` si riusa per verificare la persistenza. Se la copia pulita è già in esecuzione lo script si ferma.
- Sorgente predefinita: `release/mac-arm64/Nido.app`, poi l'ultima `release/Nido-*-arm64.dmg` montata in sola lettura, poi `/Applications/Nido.app`; `--app` e `--dmg` li sovrascrivono. La quarantena non viene rimossa.
- Keychain, permessi TCC e `NSUserDefaults` restano condivisi con l'utente macOS corrente: per un test di installazione completamente pulito serve un utente macOS separato.

## Files

- `scripts/clean-app.mjs` (created)
- `package.json` (modified)
- `README.md` (modified)
