import type { Placement } from '@/shared/common/types'
import { t } from '@/shared/renderer/i18n'
import type { IconName } from '@/shared/renderer/ui/Icon'

export interface TabAction {
  icon: IconName
  label: string
  command: string
}

export function tabAction(kind: Placement['kind'] | null | undefined, loaded: boolean): TabAction | null {
  if (kind === 'regular') {
    return { icon: 'close', label: t('Close tab'), command: 'tabs.close' }
  }
  if (loaded) {
    return { icon: 'minus', label: t('Unload tab'), command: 'tabs.unload' }
  }
  return null
}
