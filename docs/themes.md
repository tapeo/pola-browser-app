# Themes

Pola reads its themes from JSON files, one file per theme, in the `themes` folder inside the app data directory:

`~/Library/Application Support/Pola/themes/`

The folder is created at startup. Settings › Appearance shows the appearance mode cards and a card for every theme, with one orb per mode the theme supports, and applies a new selection right away, without a restart. Pola watches the folder: saving a theme file updates the interface immediately.

## Files

- One theme is one file, named `<id>.json`. The file name is the theme id: lowercase letters, digits and hyphens, up to 48 characters (`^[a-z0-9][a-z0-9-]{0,47}$`).
- The ids `system`, `haze`, `terminal-paper`, `high-contrast`, `dusk`, `dune` and `glass` are reserved for System and the built-in themes. A user file with a reserved id is shown as an error: rename the file to load it again.
- The ids `slack`, `snapshot`, `nier-automata` and `classic-blue` are retired ids: they stay reserved, and a saved selection that still uses one switches to Haze, System, Terminal Paper and Haze at startup.
- Fjord, Gallery, Graphite, Paper, Plum, Dossier, Blueprint and Risograph are former built-in themes, now in the theme gallery at polabrowser.com/themes. Their ids are free for user files: a saved selection switches to Terminal Paper, Haze or System at startup, unless a user file with that id exists.
- Pola writes `theme.schema.json` in the same folder from the token registry, for autocompletion and descriptions in editors. Add `"$schema": "./theme.schema.json"` to a theme file to use it. Files created from Pola include it.
- Pola also writes `design.md`, a self-contained guide to writing themes generated from the same registry, and rewrites it when Pola updates. The same text is in the repository as `docs/design.md`; a test keeps the two in sync. Neither file is read as a theme.
- At most 100 theme files are read, each at most 256 KiB.
- Settings › Appearance has **Edit** and **Remove** on every theme card with a file, and lists user themes with errors below the grid so they can be removed too. After a confirmation the file is moved to the Trash; if that fails, nothing changes. Each slot that used the theme switches to System. System and the built-in themes cannot be removed. When Cloud sync downloads a copy, local themes that the copy does not have are moved to the `themes.pre-sync` folder next to `themes`.
- An invalid file is shown in Settings as an error and cannot be selected. A valid file with warnings works; only the invalid keys are ignored and listed in Settings.
- The appearance mode, the light theme id and the dark theme id are saved in `state.json`. If a selected theme file disappears, Pola uses System for that slot and shows a message. If a selected theme is being edited and becomes invalid, Pola keeps the last valid version until the file is valid again; after a restart an invalid selected theme falls back to System. An appearance mode that an older version had forced by a single-mode theme is restored once at startup.

### Pasting a theme

Settings › Appearance has **Paste JSON**: paste the contents of a theme file into the text area and choose **Add theme**. Validation runs before anything is written: invalid JSON or a theme with blocking errors is listed in Settings and no file is created. A missing `version` is filled with `1`.

The file id comes from `name`, lowercased and reduced to lowercase letters, digits and hyphens, at most 40 characters, with `my-theme` as fallback. A name whose id matches a reserved id gets a suffix, for example `Haze` becomes `haze-2.json`. If a user theme already has that id, Pola asks: **Replace** overwrites the same file and id, **Keep both** writes the next free name such as `ocean-2.json`. The themes folder limit of 100 files still applies to new files.

The pasted object is written as it is, formatted with two-space indentation, so unknown keys and warnings stay visible in the file, and a `css` array stays an array while a `css` string stays a string. A new theme is assigned to both slots it supports and applied right away, without opening the editor.

### Adding a theme from the gallery

The gallery at polabrowser.com/themes has a **Use in Pola** button on every theme. It opens `pola://themes/<id>`, where `<id>` follows the theme id pattern and nothing else is accepted: no query, hash, port or other path. The link carries only the id, never a URL or JSON.

Pola opens Settings › Appearance with a panel at the top: a preview, the name and author (or "Built into Pola"), **Use theme** and **Cancel**. Nothing is saved or changed before **Use theme**, because any web page can try to open a `pola://` link. The panel is kept in memory only; closing Settings, a new link or **Cancel** drops it.

- A theme built into this version is selected without using the network.
- Any other theme is read from `https://polabrowser.com/themes/<id>/install.json` (`{ version: 1, id, name, author, source, theme? }`): no redirects, 10 seconds, 512 KiB, and the id must match. The `theme` object then goes through the same validation as Paste JSON (256 KiB).
- The file is named after the gallery id, not the theme name: `fjord.json`. A saved theme with the same content, under any file name, is selected instead of written again. A different file with that name shows **Replace** and **Keep both** in the panel right away. Replacing also selects the theme.
- A built-in theme this version does not have, a newer `install.json` version, or a theme that fails validation shows "Update Pola to use this theme." with **Check for updates**. A missing id shows "This theme is not in the gallery."; a network or server error shows **Try again**.
- A theme with `css` shows the same warning as Paste JSON.
- Links open from the system (macOS `open-url`, Windows and Linux command line, second instance), including a cold start. If the welcome window opens afterwards, Settings comes back in front.
- A `pola://themes/<id>` link clicked inside Pola is honored only when it is requested by the main frame of `https://polabrowser.com`: the `openExternal` permission is always answered `false`, and the link runs `themes.openLink` instead. A link opened in a new tab or window is denied the same way.
- **More themes** opens the gallery in a Pola tab and brings the main window forward.

Commands: `themes.openLink { id }`, `themes.applyLink { onConflict? }` (uses only the theme held by the main process, never JSON sent by a window; it always selects the theme) and `themes.cancelLink`. The panel state is `ThemesViewState.link` (`loading`, `error` with `offline`, `not-found` or `unsupported`, or `ready`). For tests, `POLA_THEMES_ORIGIN` replaces the gallery origin in unpackaged builds and in E2E runs only.

The `pola` scheme is declared in `electron-builder.yml` (`protocols`, which also covers the macOS Info.plist and the Linux `.desktop` MIME type) and in `resources/installer.nsh` for Windows, where the registry keys are removed on uninstall but kept on update. The address and shape of `install.json` is a contract with `pola-web` and does not change.

## File format

```json
{
  "$schema": "./theme.schema.json",
  "version": 1,
  "name": "Ember",
  "appearance": "dark",
  "vibrancy": false,
  "base": { "background": "#1b1410", "accent": "#ff7a33" },
  "colors": { "chrome-bg": "#140e0b", "separator": "#3a2a20", "profile-blue": "#5aa0ff" },
  "metrics": { "radius-md": 10, "row-height": 30, "font-sans": "Inter, system-ui, sans-serif" },
  "css": ":root[data-theme-id='ember'] [data-region='sidebar'] { box-shadow: inset -1px 0 0 rgba(255, 122, 51, 0.2); }"
}
```

Top-level keys:

| Key | Type | Default | Meaning |
| --- | --- | --- | --- |
| `$schema` | string | none | Schema path for editors; ignored by Pola |
| `version` | number | required | Must be `1` |
| `name` | string | file id | Name shown in Settings |
| `appearance` | `"system"`, `"light"`, `"dark"` | `"system"` | Primary mode. A light or dark theme can support the other mode through variants |
| `vibrancy` | boolean | `true` | Whether the window keeps the macOS window material |
| `material` | enum | `"sidebar"` | macOS window material while `vibrancy` is `true` (see Effects) |
| `base` | object | none | `background`, `foreground`, `accent` colors to derive a full palette |
| `colors` | object | none | Explicit color, gradient, image and shadow token overrides |
| `variants` | object | none | `light` and `dark` objects, each with `base`, `colors`, `metrics`, `regions` and `parts` |
| `metrics` | object | none | Sizes, shapes, spacing, radii, fonts, weights and animation values |
| `regions` | object | none | Token overrides limited to a `data-region` area (see Regions) |
| `parts` | object | none | Per-component tokens, direct style and state overrides (see Parts) |
| `icons` | object | none | Interface icon overrides from a fixed whitelist (see Icons) |
| `layout` | object | none | `sidebar-position`, `density`, `sidebar-order` and `hidden-parts` (see Layout and density) |
| `css` | string or array of strings | none | Advanced CSS injected after the app styles; an array is joined with newlines |

Precedence for every CSS variable, lowest to highest:

1. the defaults generated from the token registry into `src/shared/renderer/ui/tokens.generated.css`;
2. the compact defaults when `layout.density` is `"compact"`;
3. the macOS system colors from the `appearance` feature;
4. colors derived from `base`;
5. explicit `colors`;
6. the `base` and `colors` of the `variants` entry for the current mode, when that variant exists;
7. the `metrics` of the theme, then the `metrics` of the `variants` entry for the current mode.

Region overrides (`regions`) follow the same order for their own tokens and win only inside the matching `data-region` element. Component overrides (`parts`) apply to the matching `data-part` element, with variant `parts` winning over top-level `parts` and state overrides applying on top of the part.

Unknown keys and unknown tokens are warnings, not errors: the theme still loads and the rest of the file stays active. The generated `theme.schema.json` stays closed (`additionalProperties: false`) so editors flag typos while the runtime keeps reading themes written by a newer Pola.

A theme only overrides what it defines: everything else keeps the system colors or the default tokens.

The token registry in `src/features/themes/main/token-registry.ts` is the single source of truth for defaults, descriptions, validation ranges, `theme.schema.json` and the token tables below. A test keeps the generated CSS, the schema and this document in sync with it.

## Colors

Accepted color formats: `#rgb`, `#rgba`, `#rrggbb`, `#rrggbbaa`, `rgb()` and `rgba()` with comma or space syntax, and `transparent`. Colors are normalized to `#rrggbb` or `#rrggbbaa`. The background tokens `chrome-bg`, `sidebar-bg` and `panel-bg` also accept a CSS gradient (`linear-gradient()`, `radial-gradient()`, `conic-gradient()` and the repeating variants) and a `url(data:image/…)` image; remote URLs are rejected. On any other color token a gradient or image is discarded with a warning, and the token keeps its default. Shadow tokens accept a CSS `box-shadow` value.

Color tokens:

<!-- color-tokens:start -->
| Token | Meaning |
| --- | --- |
| `label` | Primary text |
| `label-2` | Secondary text |
| `label-3` | Tertiary text |
| `separator` | Dividers and borders |
| `scrollbar-thumb` | Scrollbar thumb |
| `scrollbar-thumb-hover` | Scrollbar thumb on hover or drag |
| `accent` | Accent and active controls |
| `loading-bar` | Page loading bar and tab loading ring |
| `folder-icon` | Folder icon in the sidebar |
| `folder-guide` | Vertical guide line of an open folder in the sidebar |
| `folder-guide-hover` | Folder guide line while the folder header is hovered |
| `selection` | Selected row background |
| `selection-text` | Text on accent and selection |
| `switch-knob-bg` | Switch knob |
| `focus-ring` | Keyboard focus ring |
| `private` | Private browsing accent |
| `window-bg` | Content area background |
| `text-bg` | Raised surfaces and inputs |
| `chrome-bg` | Window chrome behind sidebar and settings navigation |
| `sidebar-bg` | Paint over the sidebar and settings navigation |
| `panel-bg` | Background of menus and popovers inside app windows |
| `placeholder` | Placeholder text |
| `link` | Links |
| `fill-1` | Strongest translucent fill |
| `fill-2` | Second translucent fill |
| `fill-3` | Third translucent fill |
| `fill-4` | Lightest translucent fill |
| `scrim` | Dimmed backdrop behind previews and overlays |
| `content-shadow` | Shadow below raised content |
| `panel-shadow` | Shadow below floating panels |
| `menu-shadow` | Shadow below menus |
| `popover-shadow` | Shadow below popovers and tooltips |
| `profile-red` | Red profile color |
| `profile-orange` | Orange profile color |
| `profile-yellow` | Yellow profile color |
| `profile-green` | Green profile color |
| `profile-teal` | Teal profile color |
| `profile-blue` | Blue profile color |
| `profile-purple` | Purple profile color |
| `profile-pink` | Pink profile color |
| `essential-border` | Essential tile border |
| `essential-border-hover` | Essential tile border on hover |
| `essential-border-active` | Essential tile border when active |
| `essential-border-unloaded` | Essential tile border when unloaded |
| `essential-border-crashed` | Essential tile border when crashed |
| `essential-avatar-bg` | Essential avatar background |
| `essential-avatar-bg-active` | Essential avatar background when active |
| `essential-active-shadow` | Shadow below the active essential avatar |
| `button-bg` | Normal button background |
| `button-text` | Normal button text |
| `button-border` | Normal button border |
| `button-plain-text` | Plain button text |
| `button-primary-bg` | Primary button background |
| `button-primary-bg-hover` | Primary button background on hover and press |
| `button-primary-text` | Primary button text |
| `button-disabled-bg` | Disabled button background |
| `button-disabled-text` | Disabled button text |
| `control-shadow` | Shadow below buttons |
| `knob-shadow` | Shadow below switch knobs |
<!-- color-tokens:end -->

### Derivation from `base`

- `background`: `window-bg` is the background; `text-bg` mixes it with white (light background) or black (dark background) at 40%; `chrome-bg` is the background when `vibrancy` is `false`; if `foreground` is missing, foreground is black on a light background or white on a dark background with alpha 0.88.
- `foreground`: `label` is the foreground; `label-2` has alpha times 0.55; `label-3` times 0.3; `placeholder` times 0.3; `separator` times 0.12; `fill-1` times 0.1; `fill-2` times 0.08; `fill-3` times 0.05; `fill-4` times 0.03.
- `accent`: `accent`, `selection` and `link` are the accent; `focus-ring` has alpha times 0.5; `selection-text` is white when the accent luminance is below 0.55, otherwise black.

### Buttons

Buttons have their own text and background tokens, so a theme can restyle them without changing `accent`, `label` or `label-3`:

- Normal buttons use `button-bg`, `button-text` and `button-border`. Hover and press blend `button-text` into `button-bg`.
- Plain buttons use `button-plain-text` on the surface behind them.
- Primary buttons use `button-primary-bg`, `button-primary-bg-hover` and `button-primary-text`.
- Disabled buttons use `button-disabled-bg` and `button-disabled-text` in every variant; a disabled plain button keeps a transparent background.

When a theme, region or part sets `accent` or `selection-text`, Pola derives the primary button from them and keeps its text at 4.5:1 or more. `button-primary-bg` is the accent, shaded by up to 20% when `selection-text` needs it. If that is not enough, the accent stays as it is and the text becomes white or black, whichever reads better. `button-primary-bg-hover` moves the background 10% further from the text. A button color you set in the theme is used as written.

### Private browsing

`private` is the private browsing accent: it colors the border of the private New tab panel and the eye-off icon on the private tab badge, address chip, private toggle, new tab badge and downloads badge. Every built-in theme declares its own `private` in each mode it supports, chosen together with the rest of the palette; default is `#af52de` in light mode and `#da8fff` in dark mode, which a user theme inherits when it omits the token.

## Metrics

Metric tokens cover sizes, spacing, radii, shapes, fonts, font weights and animation values. Defaults for light and dark come from the registry and are compiled into the generated stylesheet.

`metrics` can appear at the top level and inside `variants.light` and `variants.dark`. The variant value wins over the top-level value for the same token, and the other mode keeps the top-level value.

Types:

- **px**: a number, emitted with `px`.
- **ms**: a number, emitted with `ms`.
- **number**: a number without a unit.
- **font**: a safe font family string, up to 300 characters.
- **font weight**: a whole number from 100 to 900.
- **easing**: `linear`, `ease`, `ease-in`, `ease-out`, `ease-in-out` or `cubic-bezier(a, b, c, d)`.
- **keyword**: one of the values listed for that token.
- **corner shape**: `round`, `squircle`, `bevel`, `notch`, `scoop` or `superellipse(k)` with `k` from -10 to 10.
- **radius**: see the next section.

Metric tokens:

<!-- metric-tokens:start -->
| Token | Type | Default | Range | Meaning |
| --- | --- | --- | --- | --- |
| `font-sans` | font | `system-ui, -apple-system, BlinkMacSystemFont, 'SF Pro Text', 'Helvetica Neue', sans-serif` | safe font family, up to 300 characters | Interface font family |
| `font-mono` | font | `ui-monospace, SFMono-Regular, Menlo, monospace` | safe font family, up to 300 characters | Monospace font family |
| `font-weight-regular` | font weight | `400` | 100 to 900 | Regular font weight |
| `font-weight-medium` | font weight | `500` | 100 to 900 | Medium font weight |
| `font-weight-semibold` | font weight | `600` | 100 to 900 | Semibold font weight |
| `font-weight-bold` | font weight | `700` | 100 to 900 | Bold font weight |
| `text-title` | px | `17` | 12 to 28 | Title text size |
| `text-heading` | px | `13` | 9 to 20 | Heading text size |
| `text-body` | px | `13` | 9 to 20 | Body text size |
| `text-secondary` | px | `12` | 9 to 20 | Secondary text size |
| `text-caption` | px | `11` | 9 to 20 | Caption text size |
| `text-micro` | px | `10` | 9 to 20 | Micro text size |
| `space-1` | px | `2` | 0 to 48 | Spacing step 1 |
| `space-2` | px | `4` | 0 to 48 | Spacing step 2 |
| `space-3` | px | `6` | 0 to 48 | Spacing step 3 |
| `space-4` | px | `8` | 0 to 48 | Spacing step 4 |
| `space-5` | px | `10` | 0 to 48 | Spacing step 5 |
| `space-6` | px | `12` | 0 to 48 | Spacing step 6 |
| `space-8` | px | `16` | 0 to 48 | Spacing step 8 |
| `space-10` | px | `20` | 0 to 48 | Spacing step 10 |
| `space-12` | px | `24` | 0 to 48 | Spacing step 12 |
| `radius-xs` | px | `4` | 0 to 24 | Extra small corner radius |
| `radius-sm` | px | `6` | 0 to 24 | Small corner radius |
| `radius-md` | px | `8` | 0 to 24 | Medium corner radius |
| `radius-lg` | px | `10` | 0 to 24 | Large corner radius |
| `content-radius` | px | `var(--radius-lg)` | 0 to 24 | Corner radius of the framed page; 0 makes it square |
| `corner-shape` | corner shape | `round` | round, squircle, bevel, notch, scoop, superellipse(k), k from -10 to 10 | Corner shape applied where a corner radius is used |
| `border-hairline` | px | `0.5` | 0 to 4 | Hairline border and divider width |
| `focus-ring-width` | px | `3` | 2 to 8 | Keyboard focus ring width |
| `row-height` | px | `28` | 22 to 40 | Sidebar row height |
| `control-height` | px | `24` | 18 to 32 | Control height |
| `icon-button-size` | px | `28` | 18 to 36 | Icon button size |
| `icon-button-size-sm` | px | `24` | 18 to 36 | Small icon button size |
| `icon-size` | px | `16` | 10 to 24 | Icon size |
| `icon-size-sm` | px | `14` | 10 to 24 | Small icon size |
| `chip-height` | px | `20` | 14 to 28 | Chip height |
| `duration-fast` | ms | `120` | 0 to 1000 ms | Fast animation duration |
| `duration-medium` | ms | `200` | 0 to 1000 ms | Medium animation duration |
| `duration-disclosure` | ms | `150` | 0 to 1000 ms | Disclosure animation duration |
| `ease-swift` | easing | `cubic-bezier(0.2, 0.8, 0.2, 1)` | linear, ease, ease-in, ease-out, ease-in-out, cubic-bezier(a, b, c, d) | Animation easing |
| `press-scale` | number | `0.94` | 0.85 to 1 | Scale of a pressed control |
| `tab-unloaded-opacity` | number | `0.7` | 0.4 to 1 | Title opacity on unloaded tabs. The favicon is dimmed further, in proportion; 1 turns dimming off for both |
| `tab-badge-size` | px | `12` | 8 to 20 | Unread badge height on a tab icon |
| `tab-badge-text-size` | px | `9` | 7 to 14 | Unread badge text size |
| `essential-size` | px | `40` | 28 to 56 | Essential tile size |
| `essential-padding` | px | `2` | 0 to 8 | Space between essential border and avatar |
| `essential-border-width` | px | `2` | 0 to 4 | Essential tile border width |
| `essential-gap` | px | `var(--space-4)` | 0 to 24 | Gap between essential tiles |
| `essential-radius` | radius | `capsule` | 0 to 999 px, 0 to 100 %, or capsule | Essential tile shape |
| `essential-avatar-radius` | radius | `var(--essential-radius)` | 0 to 999 px, 0 to 100 %, or capsule | Essential avatar shape |
| `essential-corner-shape` | corner shape | `var(--corner-shape)` | round, squircle, bevel, notch, scoop, superellipse(k), k from -10 to 10 | Essential tile corner shape |
| `essential-press-scale` | number | `var(--press-scale)` | 0.85 to 1 | Scale of a pressed essential tile |
| `essential-audio-size` | px | `16` | 12 to 22 | Audio badge size on an essential tile |
| `essential-audio-radius` | radius | `capsule` | 0 to 999 px, 0 to 100 %, or capsule | Audio badge shape on an essential tile |
| `essential-badge-offset` | px | `-2` | -6 to 4 | Offset of profile and audio badges outside the tile |
| `essential-profile-badge-size` | px | `11` | 8 to 16 | Profile emoji badge text size |
| `essential-dropzone-radius` | radius | `capsule` | 0 to 999 px, 0 to 100 %, or capsule | Dropzone shape while dragging into essentials |
| `essential-dropzone-border-style` | keyword | `dashed` | solid, dashed, dotted | Dropzone border style while dragging into essentials |
| `essential-drop-indicator-width` | px | `2` | 1 to 4 | Drop indicator width between essential tiles |
| `space-0-5` | px | `1` | 0 to 4 | Optical spacing step |
| `radius-2xs` | px | `2` | 0 to 12 | Smallest corner radius |
| `border-width` | px | `1` | 0 to 4 | Border and divider width |
| `ring-width` | px | `1.5` | 0 to 4 | Inset selection ring width |
| `selection-ring-width` | px | `2` | 1 to 6 | Active card ring width |
| `text-large` | px | `16` | 10 to 32 | Large text size |
| `text-xl` | px | `18` | 10 to 36 | Extra large text size |
| `icon-stroke-width` | number | `1.75` | 0.5 to 4 | Stroke width of interface icons |
| `icon-size-xs` | px | `12` | 8 to 20 | Extra small icon size |
| `icon-size-lg` | px | `18` | 12 to 28 | Large icon size |
| `icon-button-size-xs` | px | `20` | 14 to 32 | Extra small icon button size |
| `inline-input-height` | px | `22` | 16 to 32 | Inline input height |
| `form-row-min-height` | px | `32` | 20 to 48 | Minimum height of a form row |
| `keycap-size` | px | `20` | 14 to 32 | Keycap height and minimum width |
| `keycap-size-sm` | px | `18` | 12 to 28 | Small keycap height and minimum width |
| `switch-width` | px | `26` | 20 to 40 | Switch width |
| `switch-height` | px | `15` | 10 to 24 | Switch height |
| `switch-knob-size` | px | `13` | 8 to 20 | Switch knob size |
| `switch-knob-travel` | px | `11` | 6 to 24 | Switch knob travel when on |
| `select-icon-inset` | px | `7` | 0 to 16 | Inset of the select chevron from the right edge |
| `disclosure-icon-width` | px | `12` | 6 to 24 | Disclosure triangle width |
| `scrollbar-thickness` | px | `6` | 2 to 16 | Scrollbar thumb thickness |
| `emoji-cell-size` | px | `32` | 20 to 48 | Emoji picker cell size |
| `emoji-input-width` | px | `96` | 48 to 200 | Custom emoji input width |
| `form-error-min-height` | px | `14` | 10 to 28 | Minimum height of a form error line |
| `panel-blur` | px | `0` | 0 to 40 | Backdrop blur below floating panels |
| `sidebar-width-default` | px | `268` | 200 to 420 | Default sidebar width |
| `sidebar-header-height` | px | `38` | 24 to 60 | Top drag strip height in windows and sidebar |
| `sidebar-resizer-width` | px | `6` | 2 to 12 | Sidebar resize strip width |
| `sidebar-footer-height` | px | `34` | 24 to 56 | Sidebar footer height |
| `sidebar-label-width` | px | `160` | 60 to 400 | Maximum width of sidebar tooltips and rename inputs |
| `profile-name-width` | px | `84` | 40 to 200 | Maximum width of a profile name |
| `extensions-menu-width` | px | `240` | 160 to 400 | Extensions menu width |
| `content-divider-width` | px | `1` | 1 to 4 | Divider between sidebar, content and panel |
| `panel-header-height` | px | `36` | 24 to 56 | Side panel header height |
| `find-bar-height` | px | `40` | 28 to 64 | Find bar height |
| `find-field-height` | px | `26` | 18 to 40 | Find bar field height |
| `find-counter-width` | px | `34` | 20 to 60 | Minimum width of the find counter |
| `drop-indent` | px | `20` | 8 to 64 | Indent of each nested level in the sidebar |
| `folder-guide-width` | px | `1` | 0 to 4 | Width of the folder guide line, 0 hides it |
| `media-art-size` | px | `32` | 16 to 64 | Media bar artwork size |
| `download-bar-icon-size` | px | `32` | 16 to 64 | Download bar icon size |
| `newtab-panel-min-height` | px | `96` | 60 to 200 | Minimum height of the new tab panel |
| `newtab-input-height` | px | `55` | 36 to 96 | New tab address row height |
| `newtab-footer-height` | px | `40` | 28 to 64 | New tab footer height |
| `newtab-name-width` | px | `180` | 80 to 400 | Maximum profile name width in the new tab panel |
| `newtab-name-width-sm` | px | `120` | 60 to 300 | Maximum profile name width in narrow windows |
| `downloads-toolbar-height` | px | `52` | 32 to 80 | Downloads window toolbar height |
| `downloads-toolbar-leading` | px | `84` | 40 to 140 | Left padding of the downloads toolbar |
| `downloads-empty-icon-size` | px | `44` | 20 to 96 | Empty state icon size in downloads |
| `downloads-empty-hint-width` | px | `240` | 120 to 480 | Maximum width of the downloads empty hint |
| `downloads-row-min-height` | px | `54` | 32 to 96 | Minimum height of a download row |
| `downloads-icon-size` | px | `32` | 16 to 64 | Download row icon size |
| `downloads-footer-height` | px | `40` | 28 to 64 | Downloads window footer height |
| `suggestion-row-height` | px | `34` | 22 to 56 | Suggestion row height |
| `suggestion-badge-width` | px | `120` | 60 to 300 | Maximum width of a suggestion tab badge |
| `suggestion-marker-width` | px | `28` | 12 to 64 | Maximum width of the suggestion tab marker |
| `settings-nav-width` | px | `200` | 140 to 320 | Settings navigation width |
| `settings-section-width` | px | `600` | 320 to 960 | Maximum settings section width |
| `settings-editor-min-height` | px | `220` | 100 to 480 | Minimum height of the theme JSON text area |
| `settings-field-width` | px | `220` | 120 to 480 | Minimum width of a wide text field |
| `keybinding-row-min-height` | px | `36` | 24 to 64 | Minimum height of a keybinding row |
| `keybinding-keys-width` | px | `110` | 60 to 240 | Minimum width of the keybinding keys column |
| `keybinding-keys-recording-width` | px | `150` | 80 to 300 | Minimum width of the recording keybinding column |
| `theme-swatch-size` | px | `14` | 8 to 28 | Accent swatch size on a theme card |
| `theme-card-width` | px | `100` | 72 to 200 | Width of a card in the theme slider |
| `theme-grid-min-width` | px | `172` | 120 to 260 | Minimum width of a theme card in the grid |
| `theme-orb-size` | px | `44` | 24 to 96 | Diameter of a mode orb on a theme card |
| `theme-orb-badge-size` | px | `18` | 12 to 32 | Diameter of the light or dark badge on a theme orb |
| `stats-tile-width` | px | `150` | 100 to 300 | Minimum statistics tile width |
| `stats-bar-height` | px | `48` | 16 to 120 | Statistics bar track height |
| `stats-host-basis` | px | `180` | 80 to 400 | Flex basis of a statistics site host |
| `stats-track-basis` | px | `80` | 40 to 300 | Flex basis of a statistics site bar |
| `stats-track-height` | px | `4` | 2 to 16 | Statistics site bar height |
| `stats-track-min-width` | px | `40` | 20 to 120 | Minimum width of a statistics site bar |
| `stats-visits-width` | px | `64` | 40 to 160 | Minimum width of the statistics visits column |
| `welcome-top-padding` | px | `46` | 0 to 120 | Top padding of the welcome band |
| `welcome-body-width` | px | `440` | 280 to 720 | Maximum width of the welcome body |
| `welcome-preview-height` | px | `72` | 28 to 160 | Theme preview card height |
| `welcome-preview-bar-width` | px | `22` | 8 to 64 | Theme preview bar width |
| `welcome-stats-bar-height` | px | `40` | 16 to 120 | Statistics preview bar height |
| `welcome-stats-host-basis` | px | `150` | 80 to 400 | Flex basis of a statistics preview site host |
| `welcome-stats-track-basis` | px | `60` | 40 to 300 | Flex basis of a statistics preview site bar |
| `welcome-stats-track-min-width` | px | `40` | 20 to 120 | Minimum width of a statistics preview site bar |
| `welcome-stats-time-width` | px | `48` | 32 to 160 | Minimum width of the statistics preview time column |
| `welcome-stats-visits-width` | px | `60` | 40 to 160 | Minimum width of the statistics preview visits column |
<!-- metric-tokens:end -->

### Radius tokens

Radius tokens accept a shape, not only a fixed range of pixels:

- a number of px from 0 to 999, written as a JSON number;
- `"capsule"`, which resolves to `999px`;
- one to four values of the form `Npx`, `N%` or `0`, with px from 0 to 999 and percentages from 0 to 100;
- optionally `/` followed by one to four more values, for elliptical corners.

A percentage radius draws a circle only on a square element. The Essentials tile is square, while the dropzone and the drop indicator are not, so they have their own radius tokens.

| Value | Result on a square tile |
| --- | --- |
| `"50%"` or `"capsule"` | circle |
| `"12px"` or `12` | rounded square |
| `0` | square |
| `"50% 50% 50% 0"` | drop |
| `"50% / 30%"` | flattened cushion |
| `"30% 70% 70% 30% / 30% 30% 70% 70%"` | organic blob |

`radius-xs`, `radius-sm`, `radius-md` and `radius-lg` stay numeric px tokens because they are used inside `calc()`, which does not accept the `/` syntax.

### Corner shape

`corner-shape` is applied where a corner radius is used: `round` keeps normal corners, `squircle` draws iOS-like superellipses, `bevel` cuts corners and `notch` and `scoop` carve them. `superellipse(k)` takes an exponent from -10 to 10. Border, shadow and outline follow the corner shape. On a Chromium version without `corner-shape` the property is ignored and corners stay round.

The Essentials tile and avatar have their own `essential-corner-shape`, which defaults to `var(--corner-shape)`. With a radius of `50%`, `bevel` turns an Essentials tile into a diamond; `essential-corner-shape` can set a different shape for the tiles alone.

Range errors and invalid values are reported as warnings and the token keeps its default.

## Regions

`regions` overrides tokens for a single area marked with `data-region`. The regions are `sidebar`, `content`, `frame`, `settings-nav`, `settings-content`, `downloads-toolbar`, `downloads-content`, `downloads-footer` and `tab-drop`. Regions also work inside `variants.light` and `variants.dark`; the variant wins over the top-level region for the current mode.

`frame` is the full-window layer behind everything while Settings › Appearance › Page frame is on (hidden while it is off). The page sits on it with an 8 px margin and a radius from the `content-radius` metric (0 to 24 px, default `var(--radius-lg)`; 0 makes it square, and without it the shape follows the theme's `radius-lg`, so Terminal Paper stays square), and the sidebar, top bar and title bar are transparent over it. A theme that paints the sidebar with `css` should paint the same background on `frame` and leave the sidebar transparent, so the margin around the page has no visible seam. The root carries `data-content-frame='framed'` or `'flush'` for CSS that depends on the setting.

```json
{
  "version": 1,
  "regions": {
    "sidebar": { "colors": { "label": "#e8e6e3" }, "metrics": { "row-height": 32 } },
    "content": { "colors": { "window-bg": "#101418" } }
  }
}
```

In the top tab layout the bar is marked with the `sidebar` region and its controls keep the sidebar parts (`essentials`, `essential-tile`, `tab-row`, `folder-header`, `nav-row`, `url-bar`, `icon-button`), so the theme rules for the sidebar apply to the bar too. The scrolling strip does not carry `tab-list`, so structural sidebar rules for the tab list container (like the Glass scroll area) do not apply to it.

Each region accepts `base`, `colors` and `metrics` with the same validation as the top level. Pola generates scoped CSS variables (`:root [data-region='sidebar'] { … }`) from them, so the theme keeps using tokens instead of hand-written CSS. Derived tokens follow the region: when a region changes a token another token depends on (`label-3`, `label-2`, `text-bg`, `separator`, `accent`, `essential-radius`, …), the dependent variables (`scrollbar-thumb`, `folder-icon`, `essential-border`, `panel-bg`, `essential-avatar-radius`, …) are re-emitted inside the region as `var(--token)`. A token the theme sets explicitly at the top level or in a variant is not re-emitted.

## Parts

`parts` styles individual interface components. Keys are the part names from the `data-part` list in Custom CSS (the sidebar blocks, the license and update notices, the Essentials strip and tiles, tabs, folders, media and download bars, find bar, Settings navigation items, download rows, the New tab panel, the side panel header, the tab drop overlay and the shared controls `button`, `icon-button`, `text-field`, `switch`, `select`, `chip`, `form-group`, `progress-bar` and `keycap`). Each part accepts `base`, `colors`, `metrics`, `style` and `states`. `base`, `colors` and `metrics` use the same tokens as the top level and are scoped to that part. `style` sets direct properties: `background`, `color`, `border-color`, `border-width`, `border-style`, `radius`, `corner-shape`, `shadow`, `padding`, `gap`, `height`, `opacity`, `font`, `font-size`, `font-weight` and `blur`. `states` applies `colors`, `metrics` and `style` while a state matches: `hover`, `focus`, `pressed` and `disabled` on every part, plus `active`, `unloaded`, `open`, `checked` and `hovered` on the parts that declare the matching `data-*` attribute. `parts` also works inside `variants.light` and `variants.dark`.

```json
{
  "$schema": "./theme.schema.json",
  "version": 1,
  "name": "Parts sample",
  "parts": {
    "url-bar": {
      "style": { "background": "#00000012", "radius": 12, "height": 34, "padding": "0 8px" }
    },
    "tab-row": {
      "style": { "radius": 8, "border-width": 1, "border-color": "transparent" },
      "states": {
        "hover": { "style": { "background": "#0000000f" } },
        "active": { "style": { "background": "#0000001a", "border-color": "#007aff" } },
        "unloaded": { "style": { "opacity": 0.55 } }
      }
    }
  }
}
```

Pola generates `:root [data-part='<name>']` rules for `parts`, appended after region CSS. Component CSS stays active when **Custom theme CSS** is off. Run `pnpm vitest run` (the `no-raw-px` and `hooks` tests) after adding new parts or states.

## Icons

`icons` swaps an interface icon with another icon from a fixed whitelist of Lucide icons already bundled with Pola. The keys are the semantic names used by the interface; the values are kebab-case Lucide ids from the schema (`x`, `circle-x`, `arrow-left`, `star`, `pin`, `bookmark`, `history`, …). Unknown keys or ids are warnings and are ignored. The `icon-stroke-width` metric token controls the stroke width of every icon (default `1.75`).

```json
{
  "version": 1,
  "icons": { "back": "arrow-left", "close": "circle-x", "settings": "sliders-horizontal" },
  "metrics": { "icon-stroke-width": 1.5 }
}
```

## Layout and density

`layout` shapes geometry and rhythm:

| Key | Type | Default | Meaning |
| --- | --- | --- | --- |
| `sidebar-position` | `"left"`, `"right"` | `"left"` | Side on which the sidebar sits. `"right"` moves the sidebar to the right edge and the side panel next to it on its left; tabs follow the new tab area; the New tab panel stays centered on the window and never covers the sidebar. On macOS the traffic lights follow the sidebar to the top right corner. Hiding `nav-row` removes back, forward, reload, the sidebar toggle, extensions and the side panel button. |
| `density` | `"comfortable"`, `"compact"` | `"comfortable"` | `"compact"` applies tighter metric defaults (row height, controls, icons, some spacing and the essential tile) before the theme metrics; any metric in the theme still wins |
| `sidebar-order` | array of blocks | all blocks in default order | Order of the sidebar blocks from top to bottom: `nav-row`, `url-bar`, `essentials`, `tab-list`, `media-bar`, `download-bar`, `sidebar-footer`. Omitted blocks are appended in the default order |
| `hidden-parts` | array of parts | `[]` | Optional sidebar blocks to hide: `nav-row`, `url-bar`, `essentials`, `media-bar`, `download-bar`, `sidebar-footer`. `tab-list` is always shown |

Geometry values that used to be hard-coded in the stylesheets are metric tokens in the Layout, Settings, New tab, Downloads, Welcome and Suggestions groups, so they can be tuned together with the existing size tokens. A test rejects raw `px` values in the feature stylesheets: every length comes from a token.

## Effects

`material` is accepted while `vibrancy` is `true`: `sidebar` (default), `under-window`, `under-page`, `header`, `content`, `menu`, `popover`, `hud`, `tooltip`, `sheet`, `window`, `fullscreen-ui`, `titlebar` or `selection`. Pola keeps every window on the fixed macOS `sidebar` vibrancy with a transparent background and never changes the native material at runtime, because changing it while switching themes leaves compositor artifacts; with `vibrancy: false` the windows are opaque and painted by the theme in CSS, as before.

`panel-bg` is the background of menus, popovers and floating cards inside the app windows (default `var(--text-bg)`). The `panel-blur` metric token (px, default `0`) sets `backdrop-filter: blur(var(--panel-blur))` on them. The blur is visible only when `panel-bg` is translucent: a theme sets `panel-bg` to a color with alpha (0.75 or more is a good starting point) and `panel-blur` above 0. The New tab panel is a separate transparent view, so the blur never applies there, and `newtab.css` and `suggestions.css` keep using `window-bg`. Avoid gradients or images on `window-bg`, `text-bg` and `chrome-bg` if you run the contrast checks: they expect plain opaque colors on `window-bg` and `text-bg`.

## Sidebar tabs

Tabs in the sidebar have three visual states. The selected tab has a `fill-1` background and full `label` text. A loaded tab keeps full `label` text and a full-color favicon whether it is selected or not; the selected one is marked by its background and action button. An unloaded tab shows its title in `label` at `tab-unloaded-opacity` and its favicon dimmed further, in proportion, keeping the favicon's colors, and returns to full opacity on hover. Setting `tab-unloaded-opacity` to 1 turns the dimming off for both. Pola's contrast tests require unloaded tab text to reach at least 4.5:1.

Folder rows use `label` when at least one tab in the folder or its subfolders is loaded. Otherwise their icon and name dim to `tab-unloaded-opacity` and return to full opacity on hover; the count stays `label-3`.

## Essentials

The sidebar strip of essential tabs is themed with component tokens. The tile stays square and the avatar fills its inner box, so the avatar radius defaults to the tile radius. When `essential-radius` is a plain px value and `essential-avatar-radius` is not set, Pola computes the concentric inner radius in the main process: outer radius minus border width and padding. In every other case the avatar copies the tile radius as a CSS variable.

The dropzone, the drop indicator and the badges have their own tokens so they do not inherit a shape that would distort them. The dropzone border style is a keyword, the drop indicator width is a px length and the profile emoji size replaces the old hardcoded 11px.

A theme that shapes the essentials into rounded squircles with a thin border and dotted dropzone:

```json
{
  "$schema": "./theme.schema.json",
  "version": 1,
  "name": "Squircle",
  "base": { "accent": "#ff6a3d" },
  "metrics": {
    "essential-size": 44,
    "essential-radius": "28%",
    "essential-corner-shape": "squircle",
    "essential-avatar-radius": "24%",
    "essential-border-width": 1.5,
    "essential-press-scale": 0.9,
    "essential-audio-radius": "4px",
    "essential-dropzone-radius": "12px",
    "essential-dropzone-border-style": "dotted"
  },
  "colors": {
    "essential-border-active": "#ff6a3d",
    "essential-avatar-bg-active": "#ffe2d5"
  },
  "variants": {
    "dark": {
      "metrics": { "essential-border-width": 2 },
      "colors": { "essential-active-shadow": "0 0 0 3px rgba(255, 106, 61, 0.35)" }
    }
  }
}
```

For diamonds, set `"essential-radius": "50%"` together with `"essential-corner-shape": "bevel"`.

## Appearance, slots and variants

The app has an appearance mode, saved with the theme selection:

- **Match system** follows macOS: the light slot is used in light mode and the dark slot in dark mode.
- **Always light** uses the light slot all the time.
- **Always dark** uses the dark slot all the time.

Choosing a theme never changes the appearance mode, and a theme that supports a single mode never makes the whole app or the web pages dark or light. The mode changes only by hand in Settings › Appearance.

The mode sets `nativeTheme.themeSource`. Native menus, dialogs and `<select>` elements follow the mode. Two side effects follow from this: the web pages in tabs see the same `prefers-color-scheme`, and the macOS system colors used as the base layer follow the mode.

Settings › Appearance shows a card for each theme with one orb for every mode the theme supports. Clicking the light orb applies the theme to the light slot only and the dark orb applies it to the dark slot only; clicking the theme name applies it to every slot it supports. The ring on an orb marks the theme in use for that slot, with a sun for light and a moon for dark. The three cards above the grid choose the appearance mode and preview the theme of each slot. A theme supports a slot when:

- its `appearance` is `"system"`;
- its `appearance` matches the slot (`"light"` or `"dark"`);
- or it has a `variants` entry for the other slot. For example, a light theme with `variants.dark` works in both slots.

The `appearance` field in a theme file is the primary mode, not a forced app mode. A light or dark theme that should support the other slot adds the matching variant. Selecting a theme for a slot it does not support is rejected; if a theme loses support after an edit, that slot falls back to System with a message. The System theme supports both slots. A theme with errors is listed below the grid with its messages, but it cannot be selected.

The theme accent is used only inside Pola. The macOS system accent color is not changed.

## Vibrancy

Main, settings and downloads windows are created with the macOS `sidebar` vibrancy and a transparent window background, fixed at creation; `material` is part of the theme format but does not change the native window material at runtime (changing vibrancy or the window background while switching themes leaves compositor artifacts). The theme can still set `chrome-bg`, including an alpha value, to tint the area behind the sidebar.

With `vibrancy: false` the theme paints an opaque background in CSS: `chrome-bg` must resolve to an opaque color, either explicit in `colors` or derived from `window-bg` or `base.background`. If no opaque color is available, Pola shows a warning and keeps the vibrancy visible.

## Custom CSS

`css` styles the interface beyond tokens: textures, gradients, borders, glow, motion and individual areas. It is one string or an array of strings joined with newlines (Pola serializes created or duplicated themes as an array of lines; pasted themes keep their form), limited to 64 KiB on the joined text, and injected in a `<style id="pola-theme-css">` element after the app styles in every window that uses the theme (sidebar, settings, downloads, new tab, welcome, panel resizer and tab drop; the sidebar edge view does not load it). Region CSS generated from `regions` is appended after it, then component CSS generated from `parts`. The whole `css` is ignored with a warning that names the construct and the line if it:

- is not a string or an array of strings, or an item is not a string;
- is longer than 64 KiB;
- contains a backslash (write the UTF-8 character itself instead of a CSS escape);
- contains `@import`, `@charset`, `@namespace`, `image-set(`, `image(`, `src(` or `expression(`;
- contains a `url()` whose argument does not start with `data:image/`.

Stable hooks:

- `:root[data-theme='light']` and `:root[data-theme='dark']`;
- `:root[data-theme-id='<id>']`, the resolved theme id;
- `:root[data-sidebar-side='left']` and `:root[data-sidebar-side='right']`;
- `:root[data-density='comfortable']` and `:root[data-density='compact']`;
- `:root[data-window='<name>']`, with `sidebar`, `settings`, `downloads`, `newtab`, `welcome`, `panel-resizer`, `tab-drop`, `drm`, `site-settings` `passwords` and `tabspanel` set statically on the window html;
- `[data-region='<name>']` for `sidebar`, `content`, `frame`, `settings-nav`, `settings-content`, `downloads-toolbar`, `downloads-content`, `downloads-footer` and `tab-drop`, and `:root[data-content-frame='framed']` / `:root[data-content-frame='flush']`;
- `[data-part='<name>']` for `nav-row`, `url-bar`, `essentials`, `essential-tile`, `tab-list`, `tab-row`, `folder-header`, `media-bar`, `download-bar`, `sidebar-footer`, `license-notice`, `update-notice`, `find-bar`, `settings-nav-item`, `download-row`, `newtab-panel`, `tab-drop-zone`, `tab-drop-frame`, `tab-drop-pill`, `panel-header`, `button`, `icon-button`, `text-field`, `switch`, `select`, `chip`, `form-group`, `progress-bar` and `keycap`;
- state attributes always present on their parts: `data-active` (`true`, `false`) on `tab-row`, `essential-tile`, `settings-nav-item` and `icon-button`; `data-unloaded` (`true`, `false`) on `tab-row` and `essential-tile`; `data-open` (`true`, `false`) on `folder-header`; `data-checked` (`true`, `false`) on `switch`; `data-variant` (`normal`, `primary`, `plain`) on `button`; `data-hovered` (`true`, `false`), `data-drop-zone` (`main`, `panel`) and `data-panel-mode` (`open`, `closed`) on `tab-drop-zone`.

The CSS variables listed above are stable too: the generated defaults are the defaults of every token, and themes override them through `colors` and `metrics`. Class names and `data-testid` attributes in the app CSS are internal and may change between releases. Theme CSS cannot style web pages, native menus and dialogs, extension popups or the operating system title bar; the New tab and Tab drop windows are transparent, so a `background` on `:root` or `body` makes them opaque. `docs/design.md` has the full Custom CSS section with recipes, performance and accessibility notes and AI instructions; tests keep the hooks in sync with the components.

Settings › Appearance has **Custom theme CSS**, on by default. When it is off, Pola applies no theme `css` in any window while tokens, regions, parts, icons and layout still apply; region CSS generated from `regions` and component CSS generated from `parts` stay on. The value lives in the themes store slice as optional `customCss` (the slice version stays 2 so synced files from older installs keep working), is exposed as `ThemesViewState.customCss`, and is written by the `themes.setCustomCss` and `themes.toggleCustomCss` commands; the View menu has **Toggle custom theme CSS**. `ThemeSummary.hasCss` marks themes whose sanitized `css` is not blank; the theme list shows a CSS badge, dimmed when the switch is off, and Paste JSON warns before adding a theme that contains CSS. The Theme guide panel lists the recipes from `docs/design.md` through `themes.recipes` and copies one as CSS text or as a JSON array of lines through `themes.copyRecipe`.

## Built-in themes and examples

- **System** is the default for new installations, follows the system appearance and colors with accessible fallback colors, and supports both slots. It is not a file and cannot be duplicated or edited.
- **Glass** supports both slots with flat neutral gray surfaces (`#e8eaed` in light mode, `#202124` in dark mode), a graphite accent, system fonts, capsule shapes and no tint beyond the grays. Its `css` turns the address field and the bottom bar into refracting liquid glass with an SVG displacement filter (refraction 0.70, blur 1.0, specular opacity 0.20, saturation 4), so tabs scrolling underneath bend at the edges; the media player, the download bar and the license and update notices are frosted glass cards without refraction, with a light rim that follows their corners at any height; the active tab, the active pinned tab and the New tab panel share a lighter glass. It sets `layout.sidebar-order` so the tab list scrolls under the address field, and needs Custom theme CSS to show the glass; page contents are not refracted. With reduced transparency the glass becomes opaque.
- **Haze** supports both slots with soft gray-lavender chrome in light mode and deep ink-violet chrome in dark mode, opaque surfaces, matching sidebar and panel header surfaces, rounded controls and an SF-style system font. Its `css` paints a grainy gradient over the sidebar, settings navigation and downloads toolbar and footer with an inline SVG noise texture, gives the active tab and active settings item a translucent pill, softens hover states, and uses `panel-blur` 20 on a translucent `panel-bg` for floating menus. Its unloaded tab favicons are easier to see in dark mode through `tab-unloaded-opacity` 0.72. No motion beyond short color transitions, disabled with reduced motion.
- **Terminal Paper** supports both slots with warm paper and ink tones, a green accent, monospaced typography, square corners, flat surfaces without shadows and compact controls, and `icon-stroke-width` 1.5. It uses `icons` to replace back and forward with `arrow-left` and `arrow-right`.
- **High contrast** supports both slots with black text on white or white text on black, opaque surfaces, darker borders, outlined raised elements, a solid focus ring, slightly larger text, an accent border around the active sidebar row and Settings item, and `tab-unloaded-opacity` 0.65. Thicker accessibility metrics: `icon-stroke-width` 2.25, `border-hairline` 1, `focus-ring-width` 4, `ring-width` 2, `selection-ring-width` 3 and `scrollbar-thickness` 10.
- **Dusk** supports both slots with warm clay and rose surfaces, a burnt orange accent, soft rounded corners, system fonts, opaque light and dark palettes, a clearer active row through `fill-1` and no custom CSS or grain. The error red is distinct from the orange accent.
- **Dune** supports both slots with ivory and slate surfaces, a clay accent (darker in light mode to keep contrast), serif titles and a paper-cut landscape painted by its `css`: clay hills at the bottom of the sidebar and settings navigation, a sun or moon on the empty window, Essentials shaped like pebbles with their own tint, a raised active tab and a round send button on the New tab panel. It needs Custom theme CSS to show the landscape and pebbles.

Pola's tests check the built-in themes and System's fallback colors against WCAG contrast ratios on `window-bg`, `text-bg`, `chrome-bg`, gradient stops on the sidebar, the active sidebar row and the panel header, at three levels: `standard` for themes with partial palettes, `full` for complete palettes and System, and `strict` for High contrast. The shared targets are `label` 7:1, `label-2` 4.5:1, `link` 4.5:1, `accent` 3:1 and `selection-text` 4.5:1 on `selection`; unloaded tab text at `tab-unloaded-opacity` must reach at least 4.5:1; the full level also requires every token and all 8 `profile-*` colors to be defined, `label-3` and `placeholder` at least 3:1, `focus-ring` at least 3:1 and `selection-text` 4.5:1 on `accent`. Button text must reach 4.5:1 on its background in every state (7:1 for `strict`), and disabled button text 3:1 (4.5:1 for `strict`). Keeping `label-3` at least 3:1 also keeps the Essentials tile borders readable. The same targets are a good starting point for your own themes.

Settings › Appearance has **New theme** (writes and opens a starter file and assigns it to both slots) and **Paste JSON** (adds a theme from pasted JSON) next to the Themes heading, and **More themes** (opens the gallery at polabrowser.com/themes in a Pola tab), **Theme guide** (opens the generated `design.md` with **Copy design.md** for the clipboard and the CSS recipes with **Copy CSS** and **Copy as JSON array**) and **Open themes folder** below the grid. Each theme card has **Duplicate** (copies a built-in or user theme into the same slots it occupies), and user theme cards add **Edit** and **Remove**. Selecting a theme applies it immediately.

A theme that follows the system and keeps vibrancy:

```json
{
  "$schema": "./theme.schema.json",
  "version": 1,
  "name": "Mint",
  "base": { "accent": "#2fb38a" },
  "variants": {
    "light": { "colors": { "chrome-bg": "#e6f5ef66" } },
    "dark": { "colors": { "chrome-bg": "#0f241d80" } }
  }
}
```

A fixed, opaque dark theme:

```json
{
  "$schema": "./theme.schema.json",
  "version": 1,
  "name": "Ember",
  "appearance": "dark",
  "vibrancy": false,
  "base": { "background": "#1b1410", "accent": "#ff7a33" },
  "colors": { "chrome-bg": "#140e0b", "separator": "#3a2a20", "profile-blue": "#5aa0ff" },
  "metrics": { "radius-md": 10, "row-height": 30, "font-sans": "Inter, system-ui, sans-serif" },
  "css": ":root[data-theme-id='ember'] [data-region='sidebar'] { box-shadow: inset -1px 0 0 rgba(255, 122, 51, 0.2); }"
}
```
