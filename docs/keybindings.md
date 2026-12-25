# Keyboard shortcuts

You can change every shortcut without restarting, from **Settings › Shortcuts** (⌘,) or by editing the file:

`~/Library/Application Support/Pola/keybindings.json`

## File format

The file holds only the differences from the defaults. A command that is not listed uses its default key.

```json
{
  "sidePanel.toggle": "Alt+Cmd+S",
  "media.pip": null,
  "tabs.back": "Cmd+["
}
```

- a string: one key for the command;
- an array of strings: several keys for the same command;
- `null`: the command is disabled.

Pola watches the file (`fs.watchFile`, reload with a 200 ms delay): every valid change rebuilds the map, the menu and the hints in the interface. Invalid entries are ignored and shown as errors; the rest of the file stays active. If the JSON is broken, the defaults apply and the file is not overwritten until you change it from Settings.

## Key syntax

- Modifiers: `Ctrl`, `Alt` (or `Option`), `Shift`, `Cmd` (or `Command`), in this order; the symbols `⌃ ⌥ ⇧ ⌘` are accepted too.
- The key is read from the physical `code` for letters, digits and function keys (`Alt+Cmd+P` works even though ⌥⌘P types "π"), and from the typed character for punctuation, following the Italian keyboard layout.
- A key without modifiers is valid only if it is `F1`…`F20`.
- Keys reserved by macOS that cannot be assigned: `Cmd+Q`, `Cmd+H`, `Alt+Cmd+H`, `Cmd+M`, `Cmd+\``, `Cmd+C`, `Cmd+V`, `Cmd+X`, `Cmd+Z`, `Shift+Cmd+Z`, `Cmd+A`.
- Windows and Linux use the same text labels and reserved keys (`Ctrl+W` closes the window; `Alt+F4`, `Ctrl+C`, `Ctrl+V`, `Ctrl+X`, `Ctrl+Z`, `Ctrl+Shift+Z`, `Ctrl+Y`, `Ctrl+A` cannot be assigned). On Linux AltGr input is ignored like on Windows so Italian layouts do not trigger shortcuts while typing `@`, `#` or `€`.

## Conflicts

- A user change wins over another command's default key.
- If two user changes use the same key, the command id that comes first alphabetically wins; the other is marked in red in Settings.
- When you record a key that is already in use from Settings › Shortcuts, a dialog asks whether to replace it: the other command loses that key (or is disabled, by writing `null`, if it was its only key).
- **Reset all** empties the file and brings back the defaults. **Open keybindings.json** opens it in the default editor.

## Commands and default keys

The full, current list is the one shown in Settings › Shortcuts (only commands that can run without arguments can be assigned). The main defaults:

| Command | Id | Key |
|---|---|---|
| New window | `window.new` | ⌘N (Ctrl+N on Windows and Linux) |
| Close window | `window.close` | ⇧⌘W (Ctrl+Shift+W on Windows and Linux) |
| New tab | `tabs.new` | ⌘T |
| New private tab | `private.newTab` | ⇧⌘N (Ctrl+Shift+N on Windows and Linux) |
| Edit address | `navigation.focusUrl` | ⌘L |
| Copy address | `navigation.copyUrl` | ⇧⌘C (Ctrl+Shift+C on Windows and Linux) |
| Close or unload tab | `tabs.closeOrUnload` | ⌘W |
| Reopen closed tab | `tabs.reopenClosed` | ⇧⌘T |
| Pin or unpin tab | `tabs.pinToggle` | ⌘D |
| Reload | `tabs.reload` | ⌘R |
| Hard reload | `tabs.hardReload` | ⇧⌘R |
| Reading view | `reader.toggle` | ⌥⌘R |
| Close reading view | `reader.close` | none |
| Back | `tabs.back` | ⌘[ |
| Forward | `tabs.forward` | ⌘] |
| Switch to last tab | `tabs.switchRecent` | ⌃⇥ |
| Next / previous tab | `tabs.next` / `tabs.prev` | ⌥⌘→ / ⌥⌘← |
| Go to tab 1…8 / last | `tabs.activate1`…`tabs.activate9` | ⌘1…⌘9 |
| Go to space 1…9 | `spaces.activate1`…`spaces.activate9` | ⌃1…⌃9 |
| Open preview as tab | `linkPreview.openAsTab` | ⌘O |
| Find in page | `find.open` | ⌘F |
| Next / previous match | `find.next` / `find.prev` | ⌘G / ⇧⌘G |
| Zoom in / zoom out / actual size | `tabs.zoomIn` / `tabs.zoomOut` / `tabs.zoomReset` | ⌘= and ⇧⌘= / ⌘- / ⌘0 |
| Show or hide sidebar | `shell.toggleSidebar` | ⌃⌘S |
| Show or hide side panel | `sidePanel.toggle` | ⇧⌘E |
| Picture-in-Picture | `media.pip` | ⌥⌘P |
| Show or hide downloads | `downloads.togglePanel` | ⌥⌘L |
| Toggle developer tools (docked right of the page) | `tabs.devtools` | ⌥⌘I |
| Open settings | `shell.openSettings` | ⌘, |
| Stop loading | `tabs.stop` | none |

`downloads.togglePanel` opens or focuses the Downloads window and also works while the Downloads window is focused, where it closes it.

Show or hide sidebar (⌃⌘S) hides the tab sidebar and the page takes the full window. While it is hidden the window buttons are hidden too, and the window can be moved only while the sidebar is shown. While it is hidden, resting the pointer on the window edge on the sidebar's side shows it over the page area, pushing the page aside, until the pointer leaves it; if you clicked inside it, it stays until you click the page. Show or hide sidebar (⌃⌘S) while it is shown this way keeps it open. The window buttons come back while it is shown. View › Show or hide sidebar brings it back even if the shortcut is disabled. The choice is kept after a restart and synced with the other settings. The sidebar comes back for a moment while a passkey account chooser is open.

New tab (⌘T) opens the New tab panel over the page and closes it when pressed again; Edit address (⌘L) and a click on the sidebar address field open the same panel in edit mode with the current tab's URL prefilled and selected, and Enter navigates the current tab.

Switch to last tab (⌃⇥) goes back and forth between the current tab and the last tab you viewed. Its history is shared by all spaces, is not kept after a restart, and skips the docked side-panel tab. Closing or unloading a tab removes it from the history.

Other assignable commands with no default key: `linkPreview.close`, `linkPreview.openInPanel`, `private.closeSession`, `tabs.unload`, `tabs.close`, `tabs.makeEssential`, `spaces.create`, `spaces.cleanRegular`, `spaces.unload`, `sidePanel.open`, `sidePanel.home`, `sidePanel.back`, `sidePanel.reload`, `sidePanel.close`, `media.playPause`, `media.next`, `media.prev`, `media.muteToggle`, `find.close`, `shell.chooseDownloadDir`, `downloads.openFolder`, `extensions.openStore`, `extensions.refresh`.

## Interface

Settings › Shortcuts lists the commands by category, with search. Each row shows the shortcut as keycaps; on hover or focus the shortcut becomes a field and clicking it starts capturing a new key, while Reset appears for changed commands and the × button removes the shortcut (writes `null`). Rows without a shortcut show Record shortcut on hover; disabled commands show Disabled. Esc cancels recording. The command id appears as a tooltip on the title. While recording, key dispatch is paused, so you can capture combinations such as ⌘W.
