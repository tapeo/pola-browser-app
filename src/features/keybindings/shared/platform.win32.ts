import type { KeybindingsProfile } from './platform'

export const win32KeybindingsProfile: KeybindingsProfile = {
  reservedKeys: [
    'Alt+F4',
    'Ctrl+C',
    'Ctrl+V',
    'Ctrl+X',
    'Ctrl+Z',
    'Ctrl+Y',
    'Ctrl+A'
  ],
  displayStyle: 'text',
  cmdAccelerator: 'Control',
  closeWindowKey: 'Ctrl+W'
}
