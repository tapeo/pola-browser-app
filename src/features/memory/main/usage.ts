import type { MemoryTabUsage } from '@/shared/common/types'

export interface ProcessSample {
  pid: number
  type: string
  bytes: number
}

export interface TabSample {
  tabId: string
  title: string
  favicon: string
  pid: number | null
  active: boolean
  audible: boolean
}

export interface UsageSummary {
  totalBytes: number
  tabsBytes: number
  browserBytes: number
  tabs: MemoryTabUsage[]
}

export function sumProcessBytes(processes: ProcessSample[]): number {
  let total = 0
  for (const process of processes) {
    total += process.bytes
  }
  return total
}

function tabProcessBytes(processes: ProcessSample[]): Map<number, number> {
  const result = new Map<number, number>()
  for (const process of processes) {
    if (process.type === 'Tab') {
      result.set(process.pid, process.bytes)
    }
  }
  return result
}

export function summarizeUsage(processes: ProcessSample[], samples: TabSample[]): UsageSummary {
  const totalBytes = sumProcessBytes(processes)
  const tabProcesses = tabProcessBytes(processes)
  const groups = new Map<string, MemoryTabUsage>()
  for (const sample of samples) {
    let key = `tab:${sample.tabId}`
    let bytes = 0
    if (sample.pid !== null && tabProcesses.has(sample.pid)) {
      key = `pid:${sample.pid}`
      bytes = tabProcesses.get(sample.pid) ?? 0
    }
    const existing = groups.get(key)
    if (existing) {
      existing.tabIds.push(sample.tabId)
      existing.tabCount += 1
      if (sample.active) {
        existing.active = true
      }
      if (sample.audible) {
        existing.audible = true
      }
      continue
    }
    groups.set(key, {
      tabIds: [sample.tabId],
      title: sample.title,
      favicon: sample.favicon,
      bytes,
      tabCount: 1,
      active: sample.active,
      audible: sample.audible
    })
  }
  const tabs = [...groups.values()].sort((left, right) => right.bytes - left.bytes)
  let tabsBytes = 0
  for (const entry of tabs) {
    tabsBytes += entry.bytes
  }
  if (tabsBytes > totalBytes) {
    tabsBytes = totalBytes
  }
  return { totalBytes, tabsBytes, browserBytes: totalBytes - tabsBytes, tabs }
}
