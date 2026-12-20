import type { BrowserWindow } from 'electron'
import { z } from 'zod'
import type { FeatureContext } from '@/shared/main/feature'

export interface SidebarToggleDeps {
  isHtmlFullScreen(): boolean
  isSidebarVisible(): boolean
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
      if (deps.isHtmlFullScreen()) {
        return false
      }
      deps.setSidebarVisible(!deps.isSidebarVisible())
      return true
    }
  })
}

let lastTrafficLightsShown: boolean | null = null

export function applySidebarTrafficLights(window: BrowserWindow, shown: boolean): void {
  if (process.platform !== 'darwin' || window.isDestroyed()) {
    return
  }
  if (lastTrafficLightsShown === shown) {
    return
  }
  lastTrafficLightsShown = shown
  window.setWindowButtonVisibility(shown)
}
