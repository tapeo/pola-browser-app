import { compareSeries, stats } from '../lib/stats.mjs'

function valuesFrom(samples, selector) {
  const result = []
  for (const sample of samples || []) {
    const value = selector(sample)
    if (typeof value === 'number' && Number.isFinite(value)) {
      result.push(value)
    }
  }
  return result
}

export const TABLE_ROWS = [
  {
    id: 'coldDcl',
    label: 'Cold launch, first page DCL (ms)',
    lowerIsBetter: true,
    get(result, browserId) {
      return valuesFrom(result.suites.launch?.cold?.[browserId], (sample) => sample.firstPageDclMs)
    }
  },
  {
    id: 'coldPaint',
    label: 'Cold launch, first page paint (ms)',
    lowerIsBetter: true,
    get(result, browserId) {
      return valuesFrom(result.suites.launch?.cold?.[browserId], (sample) => sample.firstPagePaintMs)
    }
  },
  {
    id: 'warmDcl',
    label: 'Warm launch, first page DCL (ms)',
    lowerIsBetter: true,
    get(result, browserId) {
      return valuesFrom(result.suites.launch?.warm?.[browserId], (sample) => sample.firstPageDclMs)
    }
  },
  {
    id: 'warmPaint',
    label: 'Warm launch, first page paint (ms)',
    lowerIsBetter: true,
    get(result, browserId) {
      return valuesFrom(result.suites.launch?.warm?.[browserId], (sample) => sample.firstPagePaintMs)
    }
  },
  {
    id: 'newTabDcl',
    label: 'New tab, DCL (ms)',
    lowerIsBetter: true,
    get(result, browserId) {
      return valuesFrom(result.suites.tabs?.newTab?.[browserId], (sample) => sample.dclMs)
    }
  },
  {
    id: 'newTabPaint',
    label: 'New tab, paint (ms)',
    lowerIsBetter: true,
    get(result, browserId) {
      return valuesFrom(result.suites.tabs?.newTab?.[browserId], (sample) => sample.paintMs)
    }
  },
  {
    id: 'tabSwitch',
    label: 'Tab switch, first frame (ms)',
    lowerIsBetter: true,
    get(result, browserId) {
      return valuesFrom(result.suites.tabs?.tabSwitch?.[browserId], (sample) => sample.toRafMs)
    }
  },
  {
    id: 'unloadedTabPaint',
    label: 'Unloaded tab, first paint (ms)',
    lowerIsBetter: true,
    get(result, browserId) {
      return valuesFrom(result.suites.tabs?.unloadedSwitch?.[browserId], (sample) => sample.paintMs)
    }
  },
  {
    id: 'localL2Dcl',
    label: 'L2 Heavy DOM, DCL (ms)',
    lowerIsBetter: true,
    get(result, browserId) {
      return valuesFrom(result.suites.local?.cold?.L2_heavy_dom?.[browserId], (sample) => sample.dclMs)
    }
  },
  {
    id: 'localL3Dcl',
    label: 'L3 Heavy JS, DCL (ms)',
    lowerIsBetter: true,
    get(result, browserId) {
      return valuesFrom(result.suites.local?.cold?.L3_heavy_js?.[browserId], (sample) => sample.dclMs)
    }
  },
  {
    id: 'localL4Dcl',
    label: 'L4 Multi-Resource, DCL (ms)',
    lowerIsBetter: true,
    get(result, browserId) {
      return valuesFrom(result.suites.local?.cold?.L4_multi_resources?.[browserId], (sample) => sample.dclMs)
    }
  },
  {
    id: 'localL2Load',
    label: 'L2 Heavy DOM, load (ms)',
    lowerIsBetter: true,
    get(result, browserId) {
      return valuesFrom(result.suites.local?.cold?.L2_heavy_dom?.[browserId], (sample) => sample.loadMs)
    }
  },
  {
    id: 'localCached',
    label: 'L2 Heavy DOM, DCL with cache (ms)',
    lowerIsBetter: true,
    get(result, browserId) {
      return valuesFrom(result.suites.local?.cached?.L2_heavy_dom_cached?.[browserId], (sample) => sample.dclMs)
    }
  },
  {
    id: 'speedometer',
    label: 'Speedometer 3.1 (score)',
    lowerIsBetter: false,
    get(result, browserId) {
      return valuesFrom(result.suites.speedometer?.runs?.[browserId], (sample) => sample.score)
    }
  },
  {
    id: 'jsCompute',
    label: 'JS compute (ms)',
    lowerIsBetter: true,
    get(result, browserId) {
      return valuesFrom(result.suites.compute?.runs?.[browserId], (sample) => sample.js?.totalMs)
    }
  },
  {
    id: 'domLayout',
    label: 'DOM layout (ms)',
    lowerIsBetter: true,
    get(result, browserId) {
      return valuesFrom(result.suites.compute?.runs?.[browserId], (sample) => sample.dom?.totalMs)
    }
  },
  {
    id: 'canvasFps',
    label: 'Canvas and compositor (fps)',
    lowerIsBetter: false,
    get(result, browserId) {
      return valuesFrom(result.suites.compute?.runs?.[browserId], (sample) => sample.render?.fps)
    }
  },
  {
    id: 'memoryOne',
    label: 'Memory, 1 heavy tab (MB)',
    lowerIsBetter: true,
    get(result, browserId) {
      return valuesFrom(result.suites.memory?.rounds?.[browserId], (sample) => sample.oneHeavyTab?.physFootprintMB)
    }
  },
  {
    id: 'memoryTen',
    label: 'Memory, 10 heavy tabs (MB)',
    lowerIsBetter: true,
    get(result, browserId) {
      return valuesFrom(result.suites.memory?.rounds?.[browserId], (sample) => sample.tenHeavyTabs?.physFootprintMB)
    }
  },
  {
    id: 'memoryClosed',
    label: 'Memory after closing 9 tabs (MB)',
    lowerIsBetter: true,
    get(result, browserId) {
      return valuesFrom(result.suites.memory?.rounds?.[browserId], (sample) => sample.afterClosingNine?.physFootprintMB)
    }
  }
]

export function buildTable(result, browsers) {
  const rows = []
  for (const definition of TABLE_ROWS) {
    const cells = {}
    for (const browser of browsers) {
      const values = definition.get(result, browser.id)
      cells[browser.id] = { values, stats: stats(values) }
    }
    const present = browsers.filter((browser) => {
      return cells[browser.id].stats.n > 0
    })
    const winners = new Set()
    let statisticalTie = false
    if (present.length >= 2) {
      let bestValue = null
      for (const candidate of present) {
        const median = cells[candidate.id].stats.median
        if (median === null) {
          continue
        }
        if (bestValue === null) {
          bestValue = median
        } else if (definition.lowerIsBetter ? median < bestValue : median > bestValue) {
          bestValue = median
        }
      }
      for (const candidate of present) {
        if (cells[candidate.id].stats.median === bestValue) {
          winners.add(candidate.id)
        }
      }
      const best = [...winners][0]
      if (best) {
        for (const other of present) {
          if (other.id === best) {
            continue
          }
          const comparison = compareSeries(
            cells[best].stats,
            cells[other.id].stats,
            definition.lowerIsBetter
          )
          if (comparison.parity) {
            statisticalTie = true
          }
        }
      }
    }
    rows.push({
      id: definition.id,
      label: definition.label,
      lowerIsBetter: definition.lowerIsBetter,
      cells,
      winners: [...winners],
      statisticalTie,
      parity: statisticalTie
    })
  }
  return rows
}
