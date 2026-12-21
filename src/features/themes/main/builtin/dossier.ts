const DOSSIER_CSS = `:root[data-theme='light'] {
  --dossier-grid: rgba(33, 31, 27, 0.05);
  --dossier-hard: #b1ad96;
}

:root[data-theme='dark'] {
  --dossier-grid: rgba(209, 205, 183, 0.035);
  --dossier-hard: #1c1a16;
}

:root {
  --radius-capsule: 0px;
}

*, *::before, *::after {
  border-radius: 0 !important;
}

body {
  letter-spacing: 0.02em;
}

::selection {
  background: var(--selection);
  color: var(--selection-text);
}

:root[data-theme='light'] [data-region='content'] {
  background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='520' height='520' fill='none' stroke='%23b8b49d' stroke-width='1'%3E%3Cpath d='M0 0L420 420M45 0L400 355M0 45L355 400'/%3E%3C/svg%3E"), url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='520' height='520' fill='none' stroke='%23b8b49d' stroke-width='1'%3E%3Cpath d='M520 520L100 100M475 520L120 165M520 475L165 120'/%3E%3C/svg%3E"), linear-gradient(to right, var(--dossier-grid) 1px, transparent 1px), linear-gradient(to bottom, var(--dossier-grid) 1px, transparent 1px);
  background-size: 520px 520px, 520px 520px, 5px 5px, 5px 5px;
  background-position: left top, right bottom, 0 0, 0 0;
  background-repeat: no-repeat, no-repeat, repeat, repeat;
}

:root[data-theme='dark'] [data-region='content'] {
  background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='520' height='520' fill='none' stroke='%23423f37' stroke-width='1'%3E%3Cpath d='M0 0L420 420M45 0L400 355M0 45L355 400'/%3E%3C/svg%3E"), url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='520' height='520' fill='none' stroke='%23423f37' stroke-width='1'%3E%3Cpath d='M520 520L100 100M475 520L120 165M520 475L165 120'/%3E%3C/svg%3E"), linear-gradient(to right, var(--dossier-grid) 1px, transparent 1px), linear-gradient(to bottom, var(--dossier-grid) 1px, transparent 1px);
  background-size: 520px 520px, 520px 520px, 5px 5px, 5px 5px;
  background-position: left top, right bottom, 0 0, 0 0;
  background-repeat: no-repeat, no-repeat, repeat, repeat;
}

[data-region='sidebar'],
[data-region='settings-nav'] {
  background-image: url("data:image/svg+xml,%3Csvg viewBox='0 0 256 256' xmlns='http://www.w3.org/2000/svg'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.9' numOctaves='4' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url%28%23n%29' opacity='0.035'/%3E%3C/svg%3E");
  background-size: 256px 256px;
  background-position: 0 0;
  background-repeat: repeat;
}

[data-region='sidebar'] [data-part='tab-row'],
[data-region='sidebar'] [data-part='folder-header'] {
  position: relative;
  background-image: linear-gradient(var(--label), var(--label));
  background-repeat: no-repeat;
  background-position: 0 0;
  background-size: 0% 100%;
  transition: background-size var(--duration-medium) var(--ease-swift), color var(--duration-fast) var(--ease-swift);
}

[data-region='sidebar'] [data-part='tab-row']:hover,
[data-region='sidebar'] [data-part='folder-header']:hover,
[data-region='sidebar'] [data-part='tab-row'][data-active='true'] {
  background-size: 100% 100%;
  color: var(--window-bg);
}

[data-region='sidebar'] [data-part='tab-row']:hover *,
[data-region='sidebar'] [data-part='folder-header']:hover *,
[data-region='sidebar'] [data-part='tab-row'][data-active='true'] * {
  color: inherit;
}

[role='menu'],
[role='listbox'],
[role='dialog'] {
  border: var(--border-width) solid var(--separator);
  border-top: 5px solid var(--label);
  border-radius: 0;
  background-color: var(--panel-bg);
  box-shadow: 6px 6px 0 var(--dossier-hard);
  backdrop-filter: none;
}

[role='tooltip'] {
  border: var(--border-width) solid var(--label);
  background-color: var(--panel-bg);
  box-shadow: 3px 3px 0 var(--dossier-hard);
  letter-spacing: 0.04em;
}

[role^='menuitem']:hover:not([aria-disabled='true']):not(:disabled),
[role='option']:hover,
[role='option'][aria-selected='true'],
[role='option'][aria-selected='true']:hover {
  background: var(--label);
  color: var(--window-bg);
}

[role^='menuitem']:hover:not([aria-disabled='true']):not(:disabled) *,
[role='option']:hover *,
[role='option'][aria-selected='true'] * {
  color: inherit;
}

[data-region='settings-content'] h2 {
  border-bottom: var(--border-width) solid var(--separator);
  padding-bottom: 0.25em;
  font-weight: var(--font-weight-regular);
  letter-spacing: 0.16em;
  text-transform: uppercase;
}

[data-region='settings-content'] h2::before {
  content: '';
  display: inline-block;
  width: 0.5em;
  height: 0.5em;
  margin-right: 0.6em;
  background: var(--label);
  vertical-align: 0.08em;
}

@media (prefers-reduced-motion: reduce) {
  [data-region='sidebar'] [data-part='tab-row'],
  [data-region='sidebar'] [data-part='folder-header'] {
    transition: none;
  }
}
`

export const DOSSIER_RAW: Record<string, unknown> = {
  version: 1,
  name: 'Dossier',
  appearance: 'system',
  vibrancy: false,
  base: { background: '#ccc8b1', foreground: '#211f1b', accent: '#211f1b' },
  colors: {
    label: '#211f1b',
    'label-2': '#4d4b3f',
    'label-3': '#595645',
    separator: '#a29e89',
    'scrollbar-thumb': '#95917d',
    'scrollbar-thumb-hover': '#595645',
    accent: '#211f1b',
    'folder-icon': '#4d4b3f',
    selection: '#211f1b',
    'selection-text': '#dcd8c2',
    'focus-ring': '#211f1b',
    'window-bg': '#ccc8b1',
    'text-bg': '#d1cdb7',
    'chrome-bg': '#ccc8b1',
    'sidebar-bg': '#bfbba4',
    'panel-bg': '#d7d3bf',
    placeholder: '#4d4b40',
    link: '#211f1b',
    'fill-1': 'rgba(33, 31, 27, 0.12)',
    'fill-2': 'rgba(33, 31, 27, 0.08)',
    'fill-3': 'rgba(33, 31, 27, 0.05)',
    'fill-4': 'rgba(33, 31, 27, 0.03)',
    'content-shadow': '2px 2px 0 #b1ad96',
    'panel-shadow': '6px 6px 0 #b1ad96',
    'menu-shadow': '6px 6px 0 #b1ad96',
    'popover-shadow': '3px 3px 0 #b1ad96',
    'control-shadow': '2px 2px 0 #b1ad96',
    'knob-shadow': '1px 1px 0 #b1ad96',
    'profile-red': '#9c3f2e',
    'profile-orange': '#8f5120',
    'profile-yellow': '#756013',
    'profile-green': '#4a6336',
    'profile-teal': '#2b6562',
    'profile-blue': '#385887',
    'profile-purple': '#664584',
    'private': '#664584',
    'profile-pink': '#8f416a',
    'essential-border': '#a29e89',
    'essential-border-hover': '#595645',
    'essential-border-active': '#211f1b',
    'essential-border-unloaded': '#b1ad96',
    'essential-border-crashed': '#9c3f2e',
    'essential-avatar-bg': '#c6c2ab',
    'essential-avatar-bg-active': '#bab5a1',
    'essential-active-shadow': '2px 2px 0 #b1ad96'
  },
  variants: {
    dark: {
      base: { background: '#2f2d26', foreground: '#d1cdb7', accent: '#d1cdb7' },
      colors: {
        label: '#d1cdb7',
        'label-2': '#aeab99',
        'label-3': '#9d9986',
        separator: '#4f4d45',
        'scrollbar-thumb': '#403e35',
        'scrollbar-thumb-hover': '#4c4a40',
        accent: '#d1cdb7',
        'folder-icon': '#aeab99',
        selection: '#d1cdb7',
        'selection-text': '#2f2d26',
        'focus-ring': '#d1cdb7',
        'window-bg': '#2f2d26',
        'text-bg': '#36342c',
        'chrome-bg': '#2f2d26',
        'sidebar-bg': '#282620',
        'panel-bg': '#3b3930',
        placeholder: '#b2b0a3',
        link: '#d1cdb7',
        'fill-1': 'rgba(209, 205, 183, 0.12)',
        'fill-2': 'rgba(209, 205, 183, 0.08)',
        'fill-3': 'rgba(209, 205, 183, 0.05)',
        'fill-4': 'rgba(209, 205, 183, 0.03)',
        'content-shadow': '2px 2px 0 #1c1a16',
        'panel-shadow': '6px 6px 0 #1c1a16',
        'menu-shadow': '6px 6px 0 #1c1a16',
        'popover-shadow': '3px 3px 0 #1c1a16',
        'control-shadow': '2px 2px 0 #1c1a16',
        'knob-shadow': '1px 1px 0 #1c1a16',
        'profile-red': '#d98a77',
        'profile-orange': '#d9a377',
        'profile-yellow': '#c9b874',
        'profile-green': '#a8bf8a',
        'profile-teal': '#8bbfb4',
        'profile-blue': '#8fb0d0',
        'profile-purple': '#b39bcf',
        'private': '#b39bcf',
        'profile-pink': '#d393b0',
        'essential-border': '#4f4d45',
        'essential-border-hover': '#aeab99',
        'essential-border-active': '#d1cdb7',
        'essential-border-unloaded': '#3a382f',
        'essential-border-crashed': '#c96b57',
        'essential-avatar-bg': '#3d3b33',
        'essential-avatar-bg-active': '#45433a',
        'essential-active-shadow': '2px 2px 0 #1c1a16'
      }
    }
  },
  metrics: {
    'font-sans': '"Helvetica Neue", Helvetica, Arial, sans-serif',
    'font-weight-regular': 400,
    'font-weight-medium': 500,
    'font-weight-semibold': 600,
    'font-weight-bold': 700,
    'radius-xs': 0,
    'radius-sm': 0,
    'radius-md': 0,
    'radius-lg': 0,
    'corner-shape': 'round',
    'border-hairline': 1,
    'border-width': 1,
    'focus-ring-width': 2,
    'row-height': 28,
    'control-height': 26,
    'icon-button-size': 26,
    'icon-button-size-sm': 22,
    'icon-size': 16,
    'icon-size-sm': 14,
    'chip-height': 20,
    'icon-stroke-width': 1.5,
    'duration-fast': 150,
    'duration-medium': 220,
    'duration-disclosure': 150,
    'ease-swift': 'cubic-bezier(0.2, 0.7, 0.2, 1)',
    'press-scale': 1,
    'tab-unloaded-opacity': 0.6,
    'essential-size': 40,
    'essential-padding': 2,
    'essential-border-width': 1,
    'essential-gap': 8,
    'essential-radius': 0,
    'essential-avatar-radius': 0,
    'essential-corner-shape': 'round',
    'essential-press-scale': 1,
    'essential-audio-radius': 0,
    'essential-badge-offset': 0,
    'essential-profile-badge-size': 11,
    'essential-dropzone-radius': 0,
    'essential-dropzone-border-style': 'dashed',
    'essential-drop-indicator-width': 2,
    'scrollbar-thickness': 8
  },
  css: DOSSIER_CSS
}
