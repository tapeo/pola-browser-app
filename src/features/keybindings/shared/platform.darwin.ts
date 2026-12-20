import type { KeybindingsProfile } from './platform'

export const darwinKeybindingsProfile: KeybindingsProfile = {
  reservedKeys: [
    'Cmd+Q',
    'Cmd+H',
    'Alt+Cmd+H',
    'Cmd+M',
    'Cmd+`',
    'Cmd+C',
    'Cmd+V',
    'Cmd+X',
    'Cmd+Z',
    'Shift+Cmd+Z',
    'Cmd+A'
  ],
  displayStyle: 'mac-symbols',
  cmdAccelerator: 'Command',
  closeWindowKey: 'Cmd+W',
  defaultKeyOverrides: {},
  remapCmdToCtrl: false
}
