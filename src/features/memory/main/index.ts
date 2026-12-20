import { app } from 'electron'
import { z } from 'zod'
import type { MemorySnapshot } from '@/shared/common/types'
import type { FeatureContext } from '@/shared/main/feature'
import { getTabManager, getTabsSlice } from '@/features/tabs/main'
import { summarizeUsage, type ProcessSample, type TabSample } from './usage'

let ctxRef: FeatureContext | null = null

function processSamples(): ProcessSample[] {
  const samples: ProcessSample[] = []
  for (const metric of app.getAppMetrics()) {
    let bytes = 0
    if (metric.memory && typeof metric.memory.workingSetSize === 'number') {
      bytes = Math.max(0, metric.memory.workingSetSize) * 1024
    }
    samples.push({ pid: metric.pid, type: metric.type, bytes })
  }
  return samples
}

export function buildSnapshot(includeTabs: boolean): MemorySnapshot {
  const processes = processSamples()
  const manager = getTabManager()
  const records = getTabsSlice().tabs
  const activeTabId = manager.getActiveTabId()
  const dockedTabId = manager.getDockedTabId()
  const samples: TabSample[] = []
  let loadedTabs = 0
  let inactiveTabs = 0
  for (const [tabId, record] of Object.entries(records)) {
    const runtime = manager.getRuntime(tabId)
    if (!runtime.loaded) {
      continue
    }
    loadedTabs += 1
    const active = tabId === activeTabId
    const docked = tabId === dockedTabId
    if (!active && !docked && !runtime.audible) {
      inactiveTabs += 1
    }
    if (!includeTabs) {
      continue
    }
    let pid: number | null = null
    const contents = manager.getWebContents(tabId)
    if (contents && !contents.isDestroyed()) {
      pid = contents.getOSProcessId()
    }
    let title = record.title
    if (!title) {
      title = record.url
    }
    samples.push({ tabId, title, favicon: record.favicon, pid, active, audible: runtime.audible })
  }
  const usage = summarizeUsage(processes, samples)
  let tabs: MemorySnapshot['tabs'] = []
  if (includeTabs) {
    tabs = usage.tabs
  }
  return {
    totalBytes: usage.totalBytes,
    loadedTabs,
    inactiveTabs,
    tabsBytes: usage.tabsBytes,
    browserBytes: usage.browserBytes,
    tabs
  }
}

function unloadInactive(): number {
  const ctx = ctxRef
  const manager = getTabManager()
  const records = getTabsSlice().tabs
  const activeTabId = manager.getActiveTabId()
  const dockedTabId = manager.getDockedTabId()
  const targets: string[] = []
  for (const tabId of Object.keys(records)) {
    const runtime = manager.getRuntime(tabId)
    if (!runtime.loaded) {
      continue
    }
    if (tabId === activeTabId || tabId === dockedTabId || runtime.audible) {
      continue
    }
    targets.push(tabId)
  }
  if (!ctx) {
    return 0
  }
  for (const tabId of targets) {
    void ctx.commands.execute('tabs.unload', { tabId }, { source: 'memory' })
  }
  ctx.ui.notify()
  return targets.length
}

export function registerMemory(ctx: FeatureContext): void {
  ctxRef = ctx
  ctx.commands.register({
    id: 'memory.snapshot',
    title: 'Read memory usage',
    category: 'Pola',
    scope: 'any',
    schema: z.object({ includeTabs: z.boolean().optional() }).optional(),
    run: (args) => buildSnapshot(args?.includeTabs === true)
  })
  ctx.commands.register({
    id: 'memory.unloadInactive',
    title: 'Unload inactive tabs',
    category: 'Pola',
    scope: 'any',
    schema: z.undefined(),
    run: () => unloadInactive()
  })
}
