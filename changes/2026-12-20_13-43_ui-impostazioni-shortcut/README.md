# Change

Ridisegnata Settings › Shortcuts per allinearla alle altre sezioni: tre bottoni a capsula per riga e id monospace facevano sembrare la pagina un pannello di debug.

# Decisions

- Ogni categoria usa `SectionHeader` + `FormGroup` come History e Statistics; le righe non disegnano più bordi e raggi propri.
- Riga: titolo a sinistra (id del comando solo come tooltip), poi `Reset` plain visibile in hover/focus e solo se `overridden`, poi il campo scorciatoia, poi una × che compare in hover/focus.
- A riposo il campo mostra solo i keycap, senza bordo né sfondo; in hover/focus sulla riga prende bordo e `--text-bg`. I comandi senza tasti mostrano "Record shortcut" solo in hover/focus; quelli disattivati mostrano "Disabled".
- Clic sul campo avvia la registrazione (focus ring, "Press keys…"); un secondo clic o Esc annulla. Cliccare un altro campo sposta la registrazione lì.
- La × scrive `null` (comando disattivato). Il vecchio "Enable" non serve: un comando disattivato è `overridden`, quindi Reset lo riporta al default.
- Conflitti: keycap rossi e riga rossa sotto il titolo con i tasti persi.
- Il path di `keybindings.json` è passato dal testo introduttivo al tooltip di "Open keybindings.json". "Reset all" è disabilitato se non ci sono modifiche. Nuovo stato vuoto per la ricerca senza risultati.
- Token invariati (`keybinding-row-min-height`, `keybinding-keys-width`, `keybinding-keys-recording-width`), così i temi esistenti restano validi. Nessuna nuova icona: la × usa la chiave `remove`.

# Files

- `src/features/keybindings/renderer/KeybindingsSection.tsx` (modified)
- `src/app/renderer/settings/settings.css` (modified)
- `docs/keybindings.md` (modified)
