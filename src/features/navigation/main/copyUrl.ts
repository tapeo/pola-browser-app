import { clipboard } from 'electron'
import { z } from 'zod'
import type { FeatureContext } from '@/shared/main/feature'
import { getTabManager } from '@/features/tabs/main'

function shownUrl(): string {
  const manager = getTabManager()
  const tabId = manager.getActivePreviewId() ?? manager.getActiveTabId()
  if (!tabId) {
    return ''
  }
  return manager.getRecord(tabId)?.url ?? ''
}

export function registerCopyUrl(ctx: FeatureContext): void {
  ctx.commands.register({
    id: 'navigation.copyUrl',
    title: 'Copy address',
    category: 'Navigation',
    defaultKeys: 'Shift+Cmd+C',
    scope: 'browser',
    schema: z.undefined(),
    run: () => {
      const url = shownUrl()
      if (!url) {
        return false
      }
      clipboard.writeText(url)
      ctx.ui.push({ type: 'address-copied' })
      return true
    }
  })
}
