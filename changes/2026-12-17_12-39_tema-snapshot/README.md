# Tema built-in Snapshot

## Change

Aggiunto il tema built-in `snapshot` ("Snapshot") in stile app moderne di condivisione foto: superfici bianche o nere opache, bordi sottilissimi, angoli arrotondati, font di sistema, blu azione `#0095f6` e una linea gradiente tramonto di 2px in cima a sidebar e navigazione di Settings.

## Decisions

- Nome e id neutri (`snapshot` / "Snapshot"), senza marchi; descrizione "Bright and airy, in the style of modern photo sharing apps".
- `appearance: 'system'` con varianti `light` e `dark` (lo stile ha entrambe le modalità); `vibrancy: false` per superfici piatte e opache (`chrome-bg` `#fafafa` in chiaro, `#000000` in scuro).
- I colori che dipendono dalla modalità stanno solo nelle varianti (`chrome-bg`, `text-bg`, `label-2`, `label-3`, `placeholder`, `separator`, `selection`, `link`, `folder-icon`, `fill-1..4`, scrollbar, ombre); al primo livello solo `base` (background `#ffffff`, foreground `#262626`, accent `#0095f6`) e i colori comuni `profile-orange #fa7e1e`, `profile-pink #d62976`, `profile-purple #962fbf`. Il resolver applica `colors` di primo livello dopo la base e prima dei colori di variante.
- Contrasto: `selection #0074cc` con testo bianco per la riga attiva (circa 4,8:1, soglia AA); accento `#0095f6` per controlli, bordi e focus ring; link `#00376b` in chiaro e `#47a9ff` in scuro. `label-3 #a8a8a8` chiaro e `#737373` scuro restano testo terziario.
- Metriche: font di sistema Apple (`-apple-system, BlinkMacSystemFont, 'SF Pro Text', 'Helvetica Neue', Helvetica, Arial, sans-serif`) e mono (`ui-monospace, 'SF Mono', Menlo, monospace`), body 13, radius 6/8/10/14, righe 32, controlli 28, icone 18/14, durate 160/220/180 ms, easing `cubic-bezier(0.2, 0.8, 0.2, 1)`.
- CSS: gradiente `linear-gradient(to right, #feda75 0%, #fa7e1e 25%, #d62976 50%, #962fbf 75%, #4f5bd5 100%)` come linea di 2px su `[data-region="sidebar"]` e `[data-region="settings-nav"]`; solo hook stabili, senza `data-theme-id` (Duplicate mantiene la linea), senza `!important`, senza classi interne. Non tocca testo o controlli.
- Id `snapshot` in `BUILTIN_THEME_IDS` (riservato: un file utente `snapshot.json` diventa errore "reserved"); ordine built-in `[graphite, dusk, classic-blue, snapshot]`.
- Rimandato: eventuale anello gradiente sulla essential attiva (`.essential-tile` è classe interna instabile e le story circles sono in lavorazione da altro agente). Da controllare a occhio che le story circles non vengano tagliate dalle nuove metriche (row-height 32, controlli 28, icone 18).
- Test aggiornati per id, nuovo tema (materiale chiaro/scuro, colori chiaro/scuro senza leak, metriche, CSS indipendente da id e senza `!important`).

## Files

- `src/features/themes/main/builtins.ts` (modified)
- `src/features/themes/main/tokens.ts` (modified)
- `src/features/themes/main/builtins.test.ts` (modified)
- `docs/themes.md` (modified)
- `README.md` (modified)

## Verification

- Sul Mac: `pnpm exec vitest run src/features/themes` (49 passati, 11 in builtins.test), ESLint sui file toccati pulito, `node scripts/check-tokens.mjs` pulito, `pnpm build` riuscito, `tsc` node e web senza errori.
- Non eseguita l'e2e: i built-in appaiono automaticamente in Settings › Appearance; controllo visivo consigliato su Snapshot in chiaro/scuro, linea gradiente, riga attiva, barra indirizzi, popover, Duplicate.
