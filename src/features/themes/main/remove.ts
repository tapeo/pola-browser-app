import { BrowserWindow } from 'electron'

import { showMessage } from '@/shared/main/dialogs'
import { t } from '@/shared/main/i18n'

import { trashThemeFile } from './actions'

export interface ThemeToRemove {
  name: string
  fileName: string
  inUse: boolean
}

function removalDetail(theme: ThemeToRemove): string {
  if (theme.inUse) {
    return t('The file {file} will be moved to the Trash. Pola will use System in its place.', { file: theme.fileName })
  }
  return t('The file {file} will be moved to the Trash.', { file: theme.fileName })
}

export async function confirmAndTrashTheme(dir: string, theme: ThemeToRemove): Promise<boolean> {
  const answer = await showMessage(BrowserWindow.getFocusedWindow(), {
    type: 'question',
    message: t('Remove "{name}"?', { name: theme.name }),
    detail: removalDetail(theme),
    buttons: [t('Remove'), t('Cancel')],
    defaultId: 1,
    cancelId: 1
  })
  if (answer.response !== 0) {
    return false
  }
  try {
    await trashThemeFile(dir, theme.fileName)
  } catch (error) {
    console.error('[pola] could not remove the theme file', error)
    await showMessage(BrowserWindow.getFocusedWindow(), {
      type: 'error',
      message: t('Could not remove the theme.'),
      detail: t('The file {file} could not be moved to the Trash.', { file: theme.fileName })
    })
    return false
  }
  return true
}
