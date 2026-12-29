const DUNE_CSS = [
  ':root {',
  '  --dune-1: #e3d5c0; --dune-2: #c9d8cf; --dune-3: #d5d3e6; --dune-4: #eecfc4; --dune-5: #c8d9e8;',
  "  --dune-hills: url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 268 120' preserveAspectRatio='none'%3E%3Cpath fill='%23e3dacc' d='M0 58C34 34 70 22 112 30C160 39 206 62 268 42V120H0Z'/%3E%3Cpath fill='%23d97757' d='M0 62C30 56 58 70 104 72C160 74 204 56 268 68V120H0Z'/%3E%3C/svg%3E\");",
  "  --dune-land: url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 1000 260' preserveAspectRatio='none'%3E%3Cpath fill='%23e8e6dc' d='M0 206C120 168 220 88 372 84C520 80 590 168 720 150C840 134 910 74 1000 66V260H0Z'/%3E%3Cpath fill='%23e3dacc' d='M0 182C90 156 170 150 290 172C440 200 560 214 700 180C820 152 900 146 1000 164V260H0Z'/%3E%3Cpath fill='%23d97757' d='M0 208C80 222 190 232 320 214C470 194 600 196 740 218C850 234 930 226 1000 210V260H0Z'/%3E%3Cpath fill='none' stroke='%23141413' stroke-width='1.6' stroke-linecap='round' vector-effect='non-scaling-stroke' d='M352 260C392 246 470 240 474 226C478 212 404 212 412 199C420 188 520 194 548 182C572 172 520 164 532 154C540 147 566 146 584 138'/%3E%3C/svg%3E\");",
  "  --dune-disc: url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 120 120'%3E%3Cpath fill='%23e9b49f' d='M61 3C92 1 118 27 117 59C116 92 93 118 60 117C27 116 2 92 3 60C4 29 29 5 61 3Z'/%3E%3C/svg%3E\");",
  '}',
  ":root[data-theme='dark'] {",
  '  --dune-1: #5a4f3f; --dune-2: #42524a; --dune-3: #4b4960; --dune-4: #66443a; --dune-5: #3f5063;',
  "  --dune-hills: url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 268 120' preserveAspectRatio='none'%3E%3Cpath fill='%2338342f' d='M0 58C34 34 70 22 112 30C160 39 206 62 268 42V120H0Z'/%3E%3Cpath fill='%239c4a2f' d='M0 62C30 56 58 70 104 72C160 74 204 56 268 68V120H0Z'/%3E%3C/svg%3E\");",
  "  --dune-land: url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 1000 260' preserveAspectRatio='none'%3E%3Cpath fill='%232d2c29' d='M0 206C120 168 220 88 372 84C520 80 590 168 720 150C840 134 910 74 1000 66V260H0Z'/%3E%3Cpath fill='%2338342f' d='M0 182C90 156 170 150 290 172C440 200 560 214 700 180C820 152 900 146 1000 164V260H0Z'/%3E%3Cpath fill='%239c4a2f' d='M0 208C80 222 190 232 320 214C470 194 600 196 740 218C850 234 930 226 1000 210V260H0Z'/%3E%3Cpath fill='none' stroke='%23faf9f5' stroke-width='1.6' stroke-linecap='round' vector-effect='non-scaling-stroke' d='M352 260C392 246 470 240 474 226C478 212 404 212 412 199C420 188 520 194 548 182C572 172 520 164 532 154C540 147 566 146 584 138'/%3E%3C/svg%3E\");",
  "  --dune-disc: url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 120 120'%3E%3Cpath fill='%23e3dacc' d='M61 3C92 1 118 27 117 59C116 92 93 118 60 117C27 116 2 92 3 60C4 29 29 5 61 3Z'/%3E%3C/svg%3E\");",
  '}',
  "[data-region='sidebar'], [data-region='settings-nav'] { background-image: var(--dune-hills); background-repeat: no-repeat; background-position: 0 100%; background-size: 100% 7.5rem; }",
  ":root[data-content-frame='framed'] [data-region='frame'] { background-image: var(--dune-hills); background-repeat: no-repeat; background-position: 0 100%; background-size: 100% calc(var(--content-gutter, 0px) + var(--content-frame-radius, 0px)); }",
  ":root[data-window='sidebar'] [data-region='content'] {",
  '  --label-2: var(--label); --label-3: var(--label);',
  '  background-image: var(--dune-land), var(--dune-disc);',
  '  background-repeat: no-repeat; background-position: 0 100%, 74% calc(100% - 8.5rem); background-size: 100% 16.25rem, 7rem 7rem;',
  '}',
  "[data-part='essential-tile'] { --dune-tone: var(--dune-1); --essential-avatar-bg: var(--dune-tone); --fill-2: var(--dune-tone); --fill-4: color-mix(in srgb, var(--dune-tone) 55%, transparent); --essential-avatar-radius: var(--essential-radius); }",
  "[data-part='essential-tile']:nth-child(5n + 2) { --dune-tone: var(--dune-2); --essential-radius: 44% 56% 60% 40% / 56% 44% 58% 42%; }",
  "[data-part='essential-tile']:nth-child(5n + 3) { --dune-tone: var(--dune-3); --essential-radius: 52% 48% 38% 62% / 42% 60% 40% 58%; }",
  "[data-part='essential-tile']:nth-child(5n + 4) { --dune-tone: var(--dune-4); --essential-radius: 40% 60% 52% 48% / 52% 40% 60% 48%; }",
  "[data-part='essential-tile']:nth-child(5n + 5) { --dune-tone: var(--dune-5); --essential-radius: 60% 40% 44% 56% / 50% 58% 42% 50%; }",
  "[data-part='essential-tile'][data-active='true'] { --essential-border-active: transparent; --essential-avatar-bg-active: color-mix(in srgb, var(--dune-tone) 70%, var(--label)); --essential-active-shadow: 0 1px 3px rgba(0, 0, 0, 0.3); }",
  "[data-part='tab-row'][data-active='true'], [data-part='folder-header'], [data-region='settings-content'] h2, [data-region='settings-content'] h3 { font-family: 'Iowan Old Style', Charter, Georgia, 'Noto Serif', 'DejaVu Serif', serif; }",
  "[data-region='settings-content'] h2, [data-region='settings-content'] h3 { font-weight: var(--font-weight-regular); letter-spacing: -0.01em; }",
  "[data-part='newtab-panel'] span:first-child > [data-part='keycap'] { min-width: 1.75rem; height: 1.75rem; border-radius: 50%; background: var(--button-primary-bg); color: var(--button-primary-text); }",
  '@media (prefers-reduced-motion: no-preference) {',
  "  [data-part='essential-tile'], [data-part='essential-tile'] > * { transition: border-radius var(--duration-medium) var(--ease-swift), border-color var(--duration-fast) var(--ease-swift), transform var(--duration-fast) var(--ease-swift); }",
  "  [data-part='essential-tile']:hover { --essential-radius: 50%; }",
  '}'
]

export const DUNE_RAW: Record<string, unknown> = {
  version: 1,
  name: 'Dune',
  appearance: 'system',
  vibrancy: false,
  base: {
    background: '#faf9f5',
    foreground: '#141413',
    accent: '#b5532f'
  },
  metrics: {
    'font-sans': "system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif",
    'font-mono': "ui-monospace, 'SF Mono', SFMono-Regular, Menlo, Consolas, monospace",
    'radius-2xs': 3,
    'radius-xs': 5,
    'radius-sm': 8,
    'radius-md': 10,
    'radius-lg': 14,
    'row-height': 32,
    'control-height': 28,
    'chip-height': 22,
    'focus-ring-width': 2,
    'icon-stroke-width': 1.5,
    'duration-fast': 140,
    'duration-medium': 240,
    'press-scale': 0.97,
    'tab-unloaded-opacity': 0.62,
    'essential-size': 44,
    'essential-padding': 0,
    'essential-border-width': 2,
    'essential-gap': 8,
    'essential-radius': '58% 42% 47% 53% / 46% 55% 45% 54%',
    'essential-dropzone-radius': 14,
    'newtab-input-height': 76,
    'newtab-footer-height': 52,
    'suggestion-row-height': 36
  },
  regions: {
    'settings-content': {
      metrics: {
        'text-title': 26
      }
    }
  },
  parts: {
    'newtab-panel': {
      metrics: {
        'font-sans': "'Iowan Old Style', Charter, Georgia, 'Noto Serif', 'DejaVu Serif', serif",
        'text-title': 24
      },
      style: {
        radius: 24
      }
    },
    'url-bar': {
      style: {
        'border-width': 1
      }
    },
    button: {
      style: {
        radius: 9
      }
    },
    select: {
      style: {
        radius: 9
      }
    }
  },
  variants: {
    light: {
      colors: {
        'window-bg': '#faf9f5',
        'text-bg': '#ffffff',
        'chrome-bg': '#f0eee6',
        label: '#141413',
        'label-2': '#5e5d59',
        'label-3': '#73726c',
        placeholder: '#73726c',
        separator: '#1414131f',
        accent: '#b5532f',
        selection: '#b5532f',
        'selection-text': '#ffffff',
        'focus-ring': '#b5532f',
        link: '#a84a28',
        'folder-icon': '#b5532f',
        'fill-1': '#1414131f',
        'fill-2': '#14141317',
        'fill-3': '#14141310',
        'fill-4': '#1414130d',
        'scrollbar-thumb': '#14141340',
        'scrollbar-thumb-hover': '#14141373',
        'content-shadow': '0 1px 2px rgba(20, 20, 19, 0.06)',
        'panel-shadow': '0 24px 60px rgba(61, 40, 28, 0.2), 0 4px 14px rgba(61, 40, 28, 0.08)',
        'menu-shadow': '0 12px 32px rgba(61, 40, 28, 0.16), 0 1px 4px rgba(61, 40, 28, 0.08)',
        'popover-shadow': '0 8px 22px rgba(61, 40, 28, 0.14)',
        'profile-red': '#a8243a',
        'profile-orange': '#a35a0a',
        'profile-yellow': '#7d6510',
        'profile-green': '#4f7038',
        'profile-teal': '#2c7069',
        'profile-blue': '#2f66a8',
        'profile-purple': '#6a5bb0',
        'profile-pink': '#a8446c',
        private: '#6a5bb0',
        'essential-border': 'transparent',
        'essential-border-hover': 'transparent',
        'essential-border-active': '#b5532f',
        'essential-border-unloaded': 'transparent',
        'essential-border-crashed': '#a8243a',
        'essential-avatar-bg': '#e3dacc',
        'essential-avatar-bg-active': '#ffffff',
        'essential-active-shadow': 'none'
      },
      parts: {
        'url-bar': {
          style: {
            background: '#ffffff',
            'border-color': '#1414131a'
          }
        },
        'tab-row': {
          states: {
            active: {
              style: {
                background: '#ffffff',
                shadow: '0 0 0 1px rgba(20, 20, 19, 0.07), 0 2px 6px rgba(20, 20, 19, 0.08)'
              }
            }
          }
        },
        'settings-nav-item': {
          states: {
            active: {
              style: {
                background: '#ffffff',
                color: '#141413',
                shadow: '0 0 0 1px rgba(20, 20, 19, 0.07), 0 2px 6px rgba(20, 20, 19, 0.08)'
              }
            }
          }
        },
        'media-bar': {
          style: {
            background: '#ffffff',
            'border-color': '#1414131a'
          }
        },
        'download-bar': {
          style: {
            background: '#ffffff',
            'border-color': '#1414131a'
          }
        },
        'form-group': {
          style: {
            background: '#ffffff',
            'border-color': '#1414131a'
          }
        },
        'sidebar-footer': {
          colors: {
            label: '#141413',
            'label-2': '#141413',
            'label-3': '#141413',
            separator: 'transparent',
            'fill-1': '#ffffff52',
            'fill-2': '#ffffff3d',
            'fill-3': '#ffffff29',
            'focus-ring': '#141413'
          }
        },
        'newtab-panel': {
          colors: {
            'window-bg': '#ffffff',
            separator: '#14141314',
            'fill-4': '#f5f3ec'
          }
        }
      }
    },
    dark: {
      base: {
        background: '#262624',
        foreground: '#faf9f5',
        accent: '#d97757'
      },
      colors: {
        'window-bg': '#262624',
        'text-bg': '#30302e',
        'chrome-bg': '#1f1e1d',
        label: '#faf9f5',
        'label-2': '#c2c0b6',
        'label-3': '#9c9a92',
        placeholder: '#9c9a92',
        separator: '#faf9f51f',
        accent: '#d97757',
        selection: '#d97757',
        'selection-text': '#141413',
        'focus-ring': '#d97757',
        link: '#e59a7f',
        'folder-icon': '#d97757',
        'fill-1': '#faf9f524',
        'fill-2': '#faf9f51a',
        'fill-3': '#faf9f512',
        'fill-4': '#faf9f50d',
        'scrollbar-thumb': '#faf9f540',
        'scrollbar-thumb-hover': '#faf9f573',
        'content-shadow': 'none',
        'panel-shadow': '0 24px 60px rgba(0, 0, 0, 0.55), 0 0 0 1px rgba(250, 249, 245, 0.06)',
        'menu-shadow': '0 12px 32px rgba(0, 0, 0, 0.45), 0 1px 4px rgba(0, 0, 0, 0.3)',
        'popover-shadow': '0 10px 26px rgba(0, 0, 0, 0.45)',
        'profile-red': '#f0707f',
        'profile-orange': '#e8a94f',
        'profile-yellow': '#dcc06a',
        'profile-green': '#9dbf85',
        'profile-teal': '#7fc0b5',
        'profile-blue': '#8fb8e8',
        'profile-purple': '#b5a8ec',
        'profile-pink': '#e595b4',
        private: '#b5a8ec',
        'essential-border': 'transparent',
        'essential-border-hover': 'transparent',
        'essential-border-active': '#d97757',
        'essential-border-unloaded': 'transparent',
        'essential-border-crashed': '#f0707f',
        'essential-avatar-bg': '#4a4339',
        'essential-avatar-bg-active': '#30302e',
        'essential-active-shadow': 'none'
      },
      parts: {
        'url-bar': {
          style: {
            background: '#3a3936',
            'border-color': '#faf9f51a'
          }
        },
        'tab-row': {
          states: {
            active: {
              style: {
                background: '#3a3936',
                shadow: 'inset 0 1px 0 rgba(250, 249, 245, 0.08), 0 2px 6px rgba(0, 0, 0, 0.3)'
              }
            }
          }
        },
        'settings-nav-item': {
          states: {
            active: {
              style: {
                background: '#3a3936',
                color: '#faf9f5',
                shadow: 'inset 0 1px 0 rgba(250, 249, 245, 0.08), 0 2px 6px rgba(0, 0, 0, 0.3)'
              }
            }
          }
        },
        'media-bar': {
          style: {
            background: '#3a3936',
            'border-color': '#faf9f51a'
          }
        },
        'download-bar': {
          style: {
            background: '#3a3936',
            'border-color': '#faf9f51a'
          }
        },
        'form-group': {
          style: {
            background: '#3a3936',
            'border-color': '#faf9f51a'
          }
        },
        'sidebar-footer': {
          colors: {
            label: '#faf9f5',
            'label-2': '#faf9f5',
            'label-3': '#faf9f5',
            separator: 'transparent',
            'fill-1': '#ffffff52',
            'fill-2': '#ffffff3d',
            'fill-3': '#ffffff29',
            'focus-ring': '#faf9f5'
          }
        },
        'newtab-panel': {
          colors: {
            'window-bg': '#30302e',
            separator: '#faf9f517',
            'fill-4': '#faf9f50a'
          }
        }
      }
    }
  },
  css: DUNE_CSS
}
