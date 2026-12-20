# Tema built-in Classic blue

## Change

Aggiunto il tema built-in `classic-blue` ("Classic blue") che riprende l'estetica dei social network di fine anni 2000: fascia blu `#3b5998` in cima a sidebar e nav delle Impostazioni, chrome grigio-azzurro `#edeff4`, superfici bianche, bordi `#bdc7d8`, Lucida Grande, metriche compatte e angoli quasi squadrati.

## Decisions

- Nome e id neutri (`classic-blue` / "Classic blue"), senza marchi; descrizione "late 2000s social network look".
- `appearance: 'light'` fissa e `vibrancy: false` con `chrome-bg` opaco `#edeff4`: main, settings e downloads diventano opachi, nessun avviso; le pagine web nei tab seguono `prefers-color-scheme: light`.
- Palette: `base` background `#f7f7f7`, foreground `#333333`, accent `#3b5998`; override espliciti per `chrome-bg`, `text-bg`, `label-2 #666666` (contrasto 5.0:1 su `#edeff4`), `label-3`, `placeholder`, `separator`, `selection #5b74a8`, `folder-icon`, `fill-1..4` blu con alpha, `scrollbar-thumb(-hover)`, `content-shadow: none`, `panel-shadow`, `profile-blue`. `label-2` è più scuro dell'originale per il contrasto.
- Metriche: stack font originale con Lucida Grande e Monaco, testo body 12, radius 0/0/2/3, righe 24, controlli 22, durate 80/120/100 ms (mai 0 per non rompere transizioni), easing `ease-out`.
- CSS con solo hook stabili `[data-region="sidebar"]` e `[data-region="settings-nav"]`: gradiente blu con filo `#29447e` alto 38px, senza classi interne, senza `!important` e non legato a `data-theme-id` così una copia Duplicate mantiene la fascia. La fascia presuppone l'altezza 38px di `.titlebar-drag`/`.settings-drag`: se cambia, aggiornare il gradiente.
- Id `classic-blue` aggiunto a `BUILTIN_THEME_IDS` (riservato: un file utente con questo id diventa errore "reserved"); ordine built-in `[graphite, dusk, classic-blue]`. `radius-capsule` resta 999px (limite noto del sistema).
- Test aggiornati per usare gli id invece degli indici e verificare il nuovo tema (light/opaco in entrambe le modalità, materiale `#edeff4`, variabili e CSS indipendente dall'id).

## Files

- `src/features/themes/main/builtins.ts` (modified)
- `src/features/themes/main/tokens.ts` (modified)
- `src/features/themes/main/builtins.test.ts` (modified)
- `docs/themes.md` (modified)
- `README.md` (modified)

## Verification

- Sul Mac: `pnpm exec vitest run src/features/themes` (45 passati, 7 in builtins.test), `pnpm exec eslint` sui file toccati, `node scripts/check-tokens.mjs`, `pnpm build`, `pnpm exec tsc -p tsconfig.node.json --noEmit` e `tsconfig.web.json --noEmit` senza errori.
- Non eseguita l'intera suite e2e: i built-in appaiono automaticamente in Settings › Appearance; controllo visivo consigliato sul Mac della fascia blu e di Duplicate.
