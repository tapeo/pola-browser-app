export function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

function cleanValues(values) {
  const result = []
  for (const value of values) {
    if (typeof value === 'number' && Number.isFinite(value)) {
      result.push(value)
    }
  }
  return result.sort((left, right) => left - right)
}

function quantile(sorted, ratio) {
  if (sorted.length === 0) {
    return null
  }
  const position = (sorted.length - 1) * ratio
  const lower = Math.floor(position)
  const upper = Math.ceil(position)
  if (lower === upper) {
    return sorted[lower]
  }
  return sorted[lower] + (sorted[upper] - sorted[lower]) * (position - lower)
}

function seededRandom(seed) {
  let state = seed >>> 0
  return () => {
    state = (Math.imul(1664525, state) + 1013904223) >>> 0
    return state / 4294967296
  }
}

function bootstrapMedianInterval(sorted, seed) {
  if (sorted.length < 2) {
    const value = sorted.length === 0 ? null : round(sorted[0])
    return [value, value]
  }
  const random = seededRandom(seed)
  const medians = []
  for (let round = 0; round < 1200; round += 1) {
    const sample = []
    for (let index = 0; index < sorted.length; index += 1) {
      sample.push(sorted[Math.floor(random() * sorted.length)])
    }
    sample.sort((left, right) => {
      return left - right
    })
    medians.push(quantile(sample, 0.5))
  }
  medians.sort((left, right) => {
    return left - right
  })
  return [round(quantile(medians, 0.025)), round(quantile(medians, 0.975))]
}

function round(value) {
  if (value === null) {
    return null
  }
  return Number(value.toFixed(2))
}

export function stats(values) {
  const sorted = cleanValues(values)
  if (sorted.length === 0) {
    return {
      n: 0,
      min: null,
      q1: null,
      median: null,
      q3: null,
      mean: null,
      p90: null,
      max: null,
      stdev: null,
      ciLow: null,
      ciHigh: null
    }
  }
  const total = sorted.reduce((sum, value) => {
    return sum + value
  }, 0)
  const mean = total / sorted.length
  const variance = sorted.reduce((sum, value) => {
    return sum + (value - mean) ** 2
  }, 0) / sorted.length
  const seed = sorted.reduce((sum, value, index) => {
    return (sum + Math.round(value * 100) * (index + 1)) >>> 0
  }, 0x9e3779b9)
  const [ciLow, ciHigh] = bootstrapMedianInterval(sorted, seed)
  return {
    n: sorted.length,
    min: round(sorted[0]),
    q1: round(quantile(sorted, 0.25)),
    median: round(quantile(sorted, 0.5)),
    q3: round(quantile(sorted, 0.75)),
    mean: round(mean),
    p90: round(quantile(sorted, 0.9)),
    max: round(sorted[sorted.length - 1]),
    stdev: round(Math.sqrt(variance)),
    ciLow,
    ciHigh
  }
}

export function compareSeries(left, right, lowerIsBetter) {
  if (!left || !right || left.n === 0 || right.n === 0) {
    return { winner: null, parity: true }
  }
  const leftLow = left.ciLow ?? left.median
  const leftHigh = left.ciHigh ?? left.median
  const rightLow = right.ciLow ?? right.median
  const rightHigh = right.ciHigh ?? right.median
  const overlaps = leftLow <= rightHigh && rightLow <= leftHigh
  if (overlaps) {
    return { winner: null, parity: true }
  }
  if (left.median === right.median) {
    return { winner: null, parity: true }
  }
  const leftWins = lowerIsBetter ? left.median < right.median : left.median > right.median
  return { winner: leftWins ? 'left' : 'right', parity: false }
}
