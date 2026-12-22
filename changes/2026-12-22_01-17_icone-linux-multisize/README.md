## Change

Icona di Pola visibile su Linux: il pacchetto installava un solo `1024x1024/apps/pola.png`, che GNOME non risolveva per dock e task switcher. Ora il pacchetto installa la stessa icona in tutte le misure hicolor.

## Decisions

- `resources/icons/` contiene `16x16.png`, `24x24.png`, `32x32.png`, `48x48.png`, `64x64.png`, `96x96.png`, `128x128.png`, `256x256.png`, `512x512.png` e `1024x1024.png`, generati da `resources/icon.png`; `electron-builder.yml` punta `linux.icon` a `resources/icons`.
- Il `.desktop` resta `com.polabrowser.pola.desktop` con `Icon=pola` e `StartupWMClass=com.polabrowser.pola`; l'app_id Wayland è `com.polabrowser.pola`, verificato con `WAYLAND_DEBUG`. Non cambiare i nomi.

## Files

- `electron-builder.yml` (modified)
- `resources/icons/*.png` (created)

## Verification

- Pacchetto `Pola-1.2.0-x64.deb` ricostruito sul client: contiene `pola.png` in tutte le dieci cartelle hicolor.
- Nella VM Ubuntu 24.04 GNOME Wayland: `Gtk.IconTheme.lookup_icon('pola', size)` risolve `/usr/share/icons/hicolor/<size>/apps/pola.png` per 16, 24, 32, 48, 64, 128, 256 e 512; `Gio.DesktopAppInfo.new('com.polabrowser.pola.desktop')` restituisce icona `pola`; Pola 1.2.0 avviata via autostart nella sessione Wayland.

fix(linux): install app icons at all hicolor sizes
