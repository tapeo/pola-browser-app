## Change

Design system in stile macOS/SwiftUI (token, colori di sistema, icone Lucide, componenti) e cambio profilo di un tab sul posto senza nuove finestre.

## Decisions

- SwiftUI non gira nel renderer Electron: si adottano regole HIG/SwiftUI con CSS token + API native Electron (vibrancy, menu, dialoghi, colori di sistema). Niente SF Symbols (licenza): Lucide (ISC) mappate in `shared/renderer/ui/Icon.tsx`.
- Nuova funzionalità `appearance` (grafo: nessuna dipendenza): legge `systemPreferences.getColor/getAccentColor` e `nativeTheme`, tiene una slice di runtime non salvata (`Store.register` con `persistent: false`) e aggiorna i token via `useSystemColors(view)`.
- Se `label` di sistema non è coerente con `nativeTheme.shouldUseDarkColors` (es. `themeSource` forzato nei test), `appearance` usa i valori di riserva di `tokens.css`. In dark, se `window-background` coincide con `text-background`, usa il fallback `#323232`.
- `scripts/check-tokens.mjs` (in `npm run lint`) vieta esadecimali nei CSS fuori da `tokens.css`.
- Il menu del profilo (`navigation.profileMenu`) è un `Menu.popup` nativo con voci radio; la scelta per un nuovo tab torna al renderer con l'evento UI `new-tab-profile`, la chiusura con `profile-menu-closed`.
- Cambio profilo tab (`tabs.openInProfile`): stesso id tab, spazio, cartella, ordine; `BrowserWindow` invariata. Il chip profilo nel campo URL è visibile anche in modifica e chiama il menu nativo.
- I test e2e usano `data-testid`/`aria-label` (`Campo indirizzo`, `profile-chip`, `tab-row`, `essential-tile`) e inviano i tasti con `sendInputEvent`.
- Icone file nei download via `app.getFileIcon` (salvate come data URL nella voce); favicon validate con `nativeImage` prima di salvarle.
- `e2e/screenshots.mjs` genera le schermate nelle 4 combinazioni tema/accento in `/tmp/nido-shots` (da cancellare).

## Files

- `src/features/appearance/**` (created)
- `src/shared/renderer/ui/**` (created: token, ui.css, Icon, components)
- `src/shared/main/store.ts`, `src/shared/common/types.ts`, `src/shared/common/constants.ts` (modified)
- `src/features/{navigation,tabs,shell,spaces,media,find,side-panel,downloads,keybindings}/**` (modified)
- `src/app/renderer/{sidebar,settings}/**` (modified)
- `src/features/navigation/renderer/UrlBar.tsx`, `src/features/keybindings/renderer/KeybindingsSection.tsx` (modified)
- `scripts/check-tokens.mjs` (created), `eslint.config.mjs`, `docs/architecture.md`, `README.md` (modified)
- `e2e/tests/*.spec.ts`, `e2e/screenshots.mjs` (modified/created)
