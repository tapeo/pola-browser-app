import { z } from 'zod'
import type { FeatureContext } from '@/shared/main/feature'

export interface SidebarToggleDeps {
  isHtmlFullScreen(): boolean
  isSidebarVisible(): boolean
  isTopTabs(): boolean
  setSidebarVisible(visible: boolean): void
}

export function registerSidebar(ctx: FeatureContext, deps: SidebarToggleDeps): void {
  ctx.commands.register({
    id: 'shell.toggleSidebar',
    title: 'Show or hide sidebar',
    category: 'Pola',
    scope: 'browser',
    defaultKeys: 'Ctrl+Cmd+S',
    schema: z.undefined(),
    run: () => {
      if (deps.isHtmlFullScreen() || deps.isTopTabs()) {
        return false
      }
      deps.setSidebarVisible(!deps.isSidebarVisible())
      return true
    }
  })
}
