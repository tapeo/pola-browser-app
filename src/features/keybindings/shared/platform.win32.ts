import type { KeybindingsProfile } from './platform'

function spaceActivationOverrides(): Record<string, string> {
  const result: Record<string, string> = {}
  for (let index = 1; index <= 9; index += 1) {
    result[`spaces.activate${index}`] = `Alt+${index}`
  }
  return result
}

export const win32KeybindingsProfile: KeybindingsProfile = {
  reservedKeys: [
    'Alt+F4',
    'Ctrl+C',
    'Ctrl+V',
    'Ctrl+X',
    'Ctrl+Z',
    'Ctrl+Shift+Z',
    'Ctrl+Y',
    'Ctrl+A'
  ],
  displayStyle: 'text',
  cmdAccelerator: 'Control',
  closeWindowKey: 'Ctrl+W',
  defaultKeyOverrides: {
    ...spaceActivationOverrides(),
    'tabs.reload': ['Ctrl+R', 'F5'],
    'tabs.hardReload': ['Ctrl+Shift+R', 'Ctrl+F5'],
    'tabs.back': 'Alt+Left',
    'tabs.forward': 'Alt+Right',
    'tabs.next': 'Ctrl+PageDown',
    'tabs.prev': 'Ctrl+PageUp',
    'tabs.devtools': ['Ctrl+Shift+I', 'F12'],
    'find.next': ['Ctrl+G', 'F3'],
    'find.prev': ['Ctrl+Shift+G', 'Shift+F3'],
    'shell.toggleSidebar': 'Ctrl+Shift+S',
    'downloads.togglePanel': 'Ctrl+J',
    'media.pip': 'Alt+Shift+P',
    'reader.toggle': 'F9',
    'private.newTab': 'Ctrl+Shift+N'
  },
  remapCmdToCtrl: true
}
