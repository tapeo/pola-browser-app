import { describe, expect, it } from 'vitest'
import { summarizeUsage, sumProcessBytes, type ProcessSample, type TabSample } from './usage'

const MIB = 1024 * 1024

function tab(tabId: string, pid: number | null, extra?: Partial<TabSample>): TabSample {
  return {
    tabId,
    title: `Tab ${tabId}`,
    favicon: '',
    pid,
    active: false,
    audible: false,
    ...extra
  }
}

describe('sumProcessBytes', () => {
  it('sums every process', () => {
    const processes: ProcessSample[] = [
      { pid: 1, type: 'Browser', bytes: 100 * MIB },
      { pid: 2, type: 'GPU', bytes: 50 * MIB },
      { pid: 3, type: 'Tab', bytes: 200 * MIB }
    ]
    expect(sumProcessBytes(processes)).toBe(350 * MIB)
  })
})

describe('summarizeUsage', () => {
  const processes: ProcessSample[] = [
    { pid: 1, type: 'Browser', bytes: 100 * MIB },
    { pid: 2, type: 'GPU', bytes: 50 * MIB },
    { pid: 10, type: 'Tab', bytes: 300 * MIB },
    { pid: 11, type: 'Tab', bytes: 120 * MIB }
  ]

  it('splits tab processes from the rest', () => {
    const summary = summarizeUsage(processes, [tab('a', 10), tab('b', 11)])
    expect(summary.totalBytes).toBe(570 * MIB)
    expect(summary.tabsBytes).toBe(420 * MIB)
    expect(summary.browserBytes).toBe(150 * MIB)
    expect(summary.tabs.map((entry) => entry.tabIds)).toEqual([['a'], ['b']])
  })

  it('groups tabs that share a process without double counting', () => {
    const summary = summarizeUsage(processes, [tab('a', 10, { active: true }), tab('b', 10, { audible: true })])
    expect(summary.tabsBytes).toBe(300 * MIB)
    expect(summary.tabs.length).toBe(1)
    const group = summary.tabs[0]
    expect(group.tabCount).toBe(2)
    expect(group.tabIds).toEqual(['a', 'b'])
    expect(group.active).toBe(true)
    expect(group.audible).toBe(true)
  })

  it('orders tabs by memory and counts unknown processes as zero', () => {
    const summary = summarizeUsage(processes, [tab('a', null), tab('b', 11), tab('c', 10)])
    expect(summary.tabs.map((entry) => entry.tabIds[0])).toEqual(['c', 'b', 'a'])
    expect(summary.tabsBytes).toBe(420 * MIB)
  })

  it('never reports more tab bytes than total bytes', () => {
    const summary = summarizeUsage([{ pid: 10, type: 'Tab', bytes: 80 * MIB }], [tab('a', 10), tab('b', 10)])
    expect(summary.tabsBytes).toBe(80 * MIB)
    expect(summary.browserBytes).toBe(0)
  })
})
