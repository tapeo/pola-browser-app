import { z } from 'zod'
import type { FeatureContext } from '@/shared/main/feature'
import { getTabManager, getTabsSlice } from '@/features/tabs/main'
import type { SpacesSlice } from './state'

export interface PanelTabHost {
  getSpacesSlice(): SpacesSlice
  mutateSpaces(mutate: (draft: SpacesSlice) => void): void
  electActive(spaceId: string, excludeTabId: string | null): string | null
  emitActive(): void
  detachFromOtherWindows?(tabId: string): void
}

export async function showTabInPanel(
  ctx: FeatureContext,
  host: PanelTabHost,
  tabId: string,
  openPanel = false
): Promise<boolean> {
  const initial = host.getSpacesSlice()
  if (!initial.placements[tabId] || !getTabsSlice().tabs[tabId]) {
    return false
  }
  if (ctx.layout.compute().targetRightWidth <= 0) {
    if (!openPanel) {
      return false
    }
    await ctx.commands.execute('sidePanel.open', { skipView: true }, { source: 'spaces' })
    if (ctx.layout.compute().targetRightWidth <= 0) {
      return false
    }
  }
  const slice = host.getSpacesSlice()
  const spaceId = slice.placements[tabId]?.spaceId ?? slice.activeSpaceId
  if (slice.activeTabIdBySpace[spaceId] === tabId) {
    host.mutateSpaces((draft) => {
      draft.activeTabIdBySpace[spaceId] = host.electActive(spaceId, tabId)
    })
    host.emitActive()
  }
  host.detachFromOtherWindows?.(tabId)
  const docked = getTabManager().dockTab(tabId)
  if (!docked && openPanel) {
    await ctx.commands.execute('sidePanel.open', undefined, { source: 'spaces' })
  }
  return docked
}

export function registerPanelTabs(ctx: FeatureContext, host: PanelTabHost): void {
  ctx.commands.register({
    id: 'tabs.showInPanel',
    title: 'Show tab in side panel',
    category: 'Tabs',
    scope: 'any',
    schema: z.object({ tabId: z.string(), openPanel: z.boolean().optional() }),
    run: (args) => showTabInPanel(ctx, host, args.tabId, args.openPanel === true)
  })
  ctx.commands.register({
    id: 'tabs.returnFromPanel',
    title: 'Show side panel page',
    category: 'Side panel',
    scope: 'any',
    schema: z.undefined(),
    run: () => {
      const manager = getTabManager()
      if (manager.getDockedTabId() === null) {
        return false
      }
      manager.undockTab()
      return true
    }
  })
}
