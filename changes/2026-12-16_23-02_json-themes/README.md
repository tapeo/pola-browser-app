# Sistema temi JSON

## Change

Aggiunto un sistema di temi basato su file JSON in `<userData>/themes/<id>.json`, con palette derivata o esplicita, metriche, varianti chiaro/scuro, CSS opzionale, reload dal vivo, validazione con errori/avvisi, temi built-in e sezione Settings › Appearance.

## Decisions

- Un file JSON per tema in `<userData>/themes/`, id dal nome file (`^[a-z0-9][a-z0-9-]{0,47}$`), riservati `system`, `graphite`, `dusk`; max 100 file da 256 KiB, `theme.schema.json` rigenerato all'avvio e `$schema` nei file creati.
- Insieme al tema del file si usano `nativeTheme.themeSource` (menu nativi e `prefers-color-scheme` seguono il tema) e il materiale finestra via `setWindowMaterial`: `vibrancy: false` rende opache main, settings e downloads, serve `chrome-bg` opaco altrimenti avviso e vibrancy attiva.
- Architettura: nuova feature `themes` (`[]` nel grafo), che non importa `appearance` né `shell`; il renderer fonde `view.appearance.colors` e `view.themes.vars` in un unico hook `useThemeStyles` e rimuove le variabili non più applicate. `src/features/appearance/renderer` eliminato.
- Token: nomi uguali alle variabili CSS di `tokens.css` senza `--` (colori, `chrome-bg` nuovo default `transparent`, `content-shadow` come shadow, metriche con range); `radius-capsule`, altezze titlebar/find/panel e limiti larghezze non sono temabili. I colori profilo sono temabili, `PROFILE_COLOR_HEX` resta fisso.
- Precedenza variabili: `tokens.css` < colori di sistema `appearance` < derivati da `base` < `colors` < variante `light`/`dark` per la modalità. `appearance: light|dark` fisso ignora la variante opposta con avviso.
- Tema attivo salvato nella slice persistente `themes` (`activeId`, default `system`); file attivo invalido durante la modifica: resta in memoria l'ultima versione valida; all'avvio file invalido o mancante ricade su System con messaggio in Impostazioni.
- CSS opzionale limitato a 64 KiB, iniettato in `<style id="nido-theme-css">` dopo gli stili dell'app; vietati `@import/@charset/@namespace`, backslash, `image-set(`, `image(`, `src(`, `expression(`, `url()` non `data:image/`. Hook stabili: `data-theme`, `data-theme-id`, `data-region=sidebar|content|settings-nav|settings-content`. Immagine di sfondo rimandata alla v2.
- Comandi `themes.select|create|duplicate|openFile|openFolder`; in `NIDO_E2E=1` non si apre l'editor con `shell.openPath`.
- Concorrenza con altre feature: `Settings.tsx` e `docs/architecture.md` modificati anche da altri agenti; tenere uniti `appearance` nella union `Section` e le righe `themes` nel grafo/slice/README.

## Files

- `docs/themes.md` (created)
- `src/features/themes/main/color.ts` (created)
- `src/features/themes/main/tokens.ts` (created)
- `src/features/themes/main/css.ts` (created)
- `src/features/themes/main/parse.ts` (created)
- `src/features/themes/main/resolve.ts` (created)
- `src/features/themes/main/builtins.ts` (created)
- `src/features/themes/main/schema.ts` (created)
- `src/features/themes/main/files.ts` (created)
- `src/features/themes/main/index.ts` (created)
- `src/features/themes/main/color.test.ts` (created)
- `src/features/themes/main/tokens.test.ts` (created)
- `src/features/themes/main/css.test.ts` (created)
- `src/features/themes/main/parse.test.ts` (created)
- `src/features/themes/main/resolve.test.ts` (created)
- `src/features/themes/main/builtins.test.ts` (created)
- `src/features/themes/main/schema.test.ts` (created)
- `src/features/themes/main/files.test.ts` (created)
- `src/features/themes/renderer/useThemeStyles.ts` (created)
- `src/features/themes/renderer/ThemesSection.tsx` (created)
- `src/features/themes/renderer/index.ts` (created)
- `src/features/appearance/renderer/index.ts` (deleted)
- `src/shared/common/types.ts` (modified)
- `src/app/main/features.ts` (modified)
- `src/features/shell/main/index.ts` (modified)
- `src/app/renderer/sidebar/Sidebar.tsx` (modified)
- `src/app/renderer/sidebar/sidebar.css` (modified)
- `src/app/renderer/settings/Settings.tsx` (modified)
- `src/app/renderer/settings/settings.css` (modified)
- `src/shared/renderer/ui/tokens.css` (modified)
- `eslint.config.mjs` (modified)
- `docs/architecture.md` (modified)
- `README.md` (modified)
- `e2e/tests/themes.spec.ts` (created)

## Verification

- Sul Mac: `pnpm exec tsc -p tsconfig.web.json --noEmit`, `tsc -p tsconfig.node.json` filtrato sui file themes/shell/app (nessun errore nostro; restano errori transitori di un'agente su `spaces/main/folderState.ts`), `pnpm exec eslint` sui file toccati, `node scripts/check-tokens.mjs`, `node scripts/check-licenses.mjs`, `pnpm exec vitest run src/features/themes` (43 passati), `pnpm build`, `pnpm e2e -- themes.spec.ts` (29 passati, incluso `themes.spec.ts`).
