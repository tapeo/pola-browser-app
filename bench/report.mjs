import fs from 'node:fs'
import path from 'node:path'

import { buildTable } from './report/metrics.mjs'

function escapeHtml(value) {
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
}

function formatValue(value, lowerIsBetter) {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return '—'
  }
  if (lowerIsBetter) {
    return value >= 100 ? value.toFixed(1) : value.toFixed(2)
  }
  return value >= 100 ? value.toFixed(1) : value.toFixed(2)
}

function cellTitle(cell) {
  const summary = cell.stats
  if (summary.n === 0) {
    return 'no data'
  }
  return `median ${summary.median}, 95% CI ${summary.ciLow}–${summary.ciHigh}, n=${summary.n}, IQR ${summary.q1}–${summary.q3}`
}

function renderTable(result, browsers) {
  const rows = buildTable(result, browsers)
  const headerCells = browsers.map((browser) => {
    const className = browser.id === 'pola' ? 'bench-cell pola' : 'bench-cell'
    return `<th class="${className}">${escapeHtml(browser.name)}</th>`
  }).join('')
  const bodyRows = rows.map((row) => {
    const cells = browsers.map((browser) => {
      const cell = row.cells[browser.id]
      const isWinner = row.winners.includes(browser.id)
      const value = formatValue(cell.stats.median, row.lowerIsBetter)
      const className = browser.id === 'pola' ? 'bench-cell pola' : 'bench-cell'
      const valueClass = isWinner ? 'bench-value winner' : 'bench-value'
      const title = escapeHtml(cellTitle(cell))
      return `<td class="${className}" title="${title}"><span class="${valueClass}">${value}</span></td>`
    }).join('')
    return `<tr><th scope="row" class="bench-label">${escapeHtml(row.label)}</th>${cells}</tr>`
  }).join('\n')
  const titleRows = rows.map((row) => {
    const suffix = row.statisticalTie ? ' (interval overlap)' : ''
    return `${row.id}: ${row.winners.length > 0 ? `best median ${row.winners.join(', ')}` : 'insufficient data'}${suffix}`
  }).join('\n')
  return `<table class="bench-table">
<thead><tr><th class="bench-label bench-heading">Benchmarks</th>${headerCells}</tr></thead>
<tbody>
${bodyRows}
</tbody>
</table>
<p class="table-note">Note: values are medians. Bold marks the best value in each row (lowest time and memory, highest score and frame rate). <span class="hint" title="${escapeHtml(titleRows)}">Hover a value for 95% bootstrap interval details; overlapping intervals mean the difference is not statistically conclusive.</span></p>`
}

function formatTimestamp(value) {
  if (!value) {
    return 'unknown'
  }
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) {
    return String(value)
  }
  return `${date.toISOString().slice(0, 16).replace('T', ' ')} UTC`
}

function renderBrowserList(browsers, result) {
  const items = browsers.map((browser) => {
    const info = result.meta.browsers?.[browser.id] || {}
    const version = info.version ? ` ${info.version}` : ''
    const chromium = info.chromium ? ` (Chromium ${info.chromium})` : ''
    return `<li><strong>${escapeHtml(browser.name)}${escapeHtml(version)}</strong>${escapeHtml(chromium)}<span class="muted"> · ${escapeHtml(info.path || 'path not recorded')}</span></li>`
  }).join('\n')
  return `<ul class="browser-list">${items}</ul>`
}

function renderEnvironment(result) {
  const meta = result.meta
  const machine = meta.machine || {}
  const rows = [
    ['Machine', `${machine.model || 'unknown'} · ${machine.chip || 'unknown'} · ${machine.memoryGB || '?'} GB RAM`],
    ['macOS', `${machine.macos || 'unknown'} · ${machine.cores || '?'} cores`],
    ['Run', `${formatTimestamp(meta.startedAt)} · ${meta.durationMs ? `${(meta.durationMs / 1000).toFixed(1)} s` : 'unknown'}`],
    ['Profile', meta.quick ? 'quick' : 'standard'],
    ['Suites', (meta.suites || []).join(', ')],
    ['Pola commit', `${meta.commit?.commit || 'unknown'}${meta.commit?.dirty ? ' (dirty)' : ''}`],
    ['Command', meta.command || 'pnpm bench']
  ]
  const body = rows.map(([key, value]) => {
    return `<div class="meta-row"><span class="meta-key">${escapeHtml(key)}</span><span class="meta-value">${escapeHtml(value)}</span></div>`
  }).join('\n')
  const warnings = (meta.preflight?.warnings || []).map((warning) => {
    return `<li>${escapeHtml(warning)}</li>`
  }).join('')
  const warningBlock = warnings.length > 0 ? `<div class="warning-box"><strong>Run warnings</strong><ul>${warnings}</ul></div>` : ''
  return `<div class="meta-grid">${body}</div>${warningBlock}`
}

function renderRaw(result) {
  const json = JSON.stringify(result, null, 2).replaceAll('</script', '<\\/script')
  return `<details class="raw-details"><summary>Raw results (results.json)</summary><pre>${escapeHtml(json)}</pre></details><script type="application/json" id="bench-results">${json}</script>`
}

export function renderReport(result) {
  const browsers = result.meta.selectedBrowsers.map((id) => {
    return result.meta.browsers[id] || { id, name: id }
  }).map((browser) => {
    return { id: browser.id, name: browser.name || browser.id }
  })
  const table = renderTable(result, browsers)
  const environment = renderEnvironment(result)
  const browserList = renderBrowserList(browsers, result)
  const metricsNote = `Speedometer 3.1 requires network access and mostly reflects the bundled Chromium version. Memory is phys_footprint (Activity Monitor) summed over the browser process tree. Local pages are served deterministically by the suite; remote pages are indicative. Ardia runs with its bundled uBlock Origin MV2, Chrome has no extensions, Pola runs in the foreground with onboarding skipped via POLA_BENCH=1. Tab timings measure end-to-end page signals; action automation still differs between Pola commands and CDP targets, so see Method. The unloaded tab row runs only on Pola, the only selected browser with a tab unload command, and its page has a 120 ms server response delay.`
  const raw = renderRaw(result)
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Pola Browser benchmark report</title>
<style>
  :root { color-scheme: light; }
  * { box-sizing: border-box; }
  body { margin: 0; background: #f5f6f8; color: #111; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Helvetica, Arial, sans-serif; }
  .page { max-width: 1120px; margin: 0 auto; padding: 36px 22px 64px; }
  h1 { margin: 0 0 6px; font-size: 30px; letter-spacing: -0.02em; }
  h2 { margin: 34px 0 12px; font-size: 19px; letter-spacing: -0.01em; }
  .subtitle { margin: 0 0 26px; color: #5f6672; font-size: 14px; }
  .panel { background: #fff; border: 1px solid #e3e6ea; border-radius: 14px; padding: 22px; }
  .bench-wrap { background: #fff; border: 1px solid #e3e6ea; border-radius: 14px; padding: 10px 18px 16px; overflow-x: auto; }
  .bench-table { width: 100%; border-collapse: separate; border-spacing: 0; min-width: 620px; }
  .bench-table th, .bench-table td { padding: 17px 14px; text-align: center; vertical-align: middle; }
  .bench-table tbody tr + tr th, .bench-table tbody tr + tr td { border-top: 1px solid #e6e8ec; }
  .bench-heading { text-align: left; font-size: 20px; padding-left: 8px; }
  .bench-label { text-align: left; font-size: 15px; font-weight: 600; line-height: 1.25; color: #17191d; padding-left: 8px; max-width: 360px; }
  .bench-cell { font-size: 18px; font-variant-numeric: tabular-nums; }
  thead .bench-cell { font-size: 18px; font-weight: 600; line-height: 1.25; padding-top: 16px; padding-bottom: 16px; }
  th.pola { background: #eaf2ff; border-left: 2px solid #2f6fed; border-right: 2px solid #2f6fed; border-top: 2px solid #2f6fed; border-top-left-radius: 18px; border-top-right-radius: 18px; }
  td.pola { background: #eaf2ff; border-left: 2px solid #2f6fed; border-right: 2px solid #2f6fed; }
  tbody tr:last-child td.pola { border-bottom: 2px solid #2f6fed; border-bottom-left-radius: 18px; border-bottom-right-radius: 18px; }
  .bench-value { display: inline-block; font-weight: 400; }
  .bench-value.winner { font-weight: 750; }
  .table-note { color: #6d727a; font-size: 13px; line-height: 1.45; margin: 14px 4px 2px; }
  .hint { text-decoration: underline dotted; cursor: help; }
  .meta-grid { display: grid; grid-template-columns: 150px 1fr; gap: 8px 16px; font-size: 14px; }
  .meta-row { display: contents; }
  .meta-key { color: #6d727a; }
  .meta-value { font-weight: 550; overflow-wrap: anywhere; }
  .warning-box { margin-top: 18px; padding: 12px 14px; border-radius: 10px; background: #fff7e6; border: 1px solid #f0cf8a; font-size: 13px; }
  .warning-box ul { margin: 6px 0 0; padding-left: 18px; }
  .browser-list { margin: 0; padding-left: 20px; line-height: 1.7; font-size: 14px; }
  .muted { color: #6d727a; }
  .method { font-size: 14px; line-height: 1.55; color: #333840; }
  .method li { margin: 6px 0; }
  .run-command { background: #11161d; color: #e7edf5; border-radius: 10px; padding: 12px 14px; font: 13px ui-monospace, SFMono-Regular, Menlo, monospace; overflow-x: auto; }
  .raw-details { background: #fff; border: 1px solid #e3e6ea; border-radius: 12px; padding: 14px 18px; }
  .raw-details summary { cursor: pointer; font-weight: 600; font-size: 14px; }
  .raw-details pre { margin: 12px 0 0; max-height: 480px; overflow: auto; background: #f6f8fa; padding: 12px; border-radius: 8px; font-size: 11px; line-height: 1.45; }
  @media (max-width: 680px) {
    .page { padding: 22px 12px 40px; }
    .bench-table th, .bench-table td { padding: 12px 8px; }
    .bench-label { font-size: 13px; }
    .bench-cell { font-size: 15px; }
    .meta-grid { grid-template-columns: 1fr; gap: 3px; }
    .meta-key { margin-top: 8px; }
  }
</style>
</head>
<body>
<main class="page">
  <h1>${escapeHtml(browsers.map((browser) => browser.name).join(' vs '))}</h1>
  <p class="subtitle">Reproducible local benchmark suite · generated ${escapeHtml(result.meta.startedAt || '')}</p>

  <section class="bench-wrap">
    ${table}
  </section>

  <h2>Environment</h2>
  <section class="panel">${environment}</section>

  <h2>Browsers</h2>
  <section class="panel">${browserList}</section>

  <h2>Method and known asymmetries</h2>
  <section class="panel method">
    <ul>
      <li>All browsers run visible in the foreground, one at a time, at a normalized 1280×800 viewport (2× device scale). The same deterministic local pages are served by <code>bench/pages/server.mjs</code>.</li>
      <li>Interleaved ABAB order, discarded warmups, median, IQR and 95% confidence interval with deterministic bootstrap (1,200 resamples). A row is bold only when intervals do not overlap; otherwise it is a tie.</li>
      <li>${escapeHtml(metricsNote)}</li>
      <li>Run on a quiet, unlocked Mac connected to power. Run warnings above list any deviation; the report is still generated so the run can be inspected and discarded.</li>
    </ul>
  </section>

  <h2>Reproduce</h2>
  <section class="panel">
    <div class="run-command">${escapeHtml(result.meta.command || 'pnpm bench')}</div>
    <p class="method">Raw JSON is saved next to this file as <code>results.json</code> and embedded below. Regenerate this HTML with <code>pnpm bench:report &lt;results.json&gt;</code>.</p>
  </section>

  <h2>Data</h2>
  ${raw}
</main>
</body>
</html>`
}

export function writeReport(result, outputPath) {
  const html = renderReport(result)
  fs.mkdirSync(path.dirname(outputPath), { recursive: true })
  fs.writeFileSync(outputPath, html)
  return outputPath
}

export async function runReportCli(argv) {
  const args = [...argv]
  let input = null
  let output = null
  while (args.length > 0) {
    const arg = args.shift()
    if (arg === '--out') {
      output = args.shift()
    } else if (!input) {
      input = arg
    }
  }
  if (!input) {
    console.error('Usage: node bench/report.mjs <results.json | results-directory> [--out report.html]')
    process.exit(1)
  }
  let resultsPath = path.resolve(input)
  if (fs.statSync(resultsPath).isDirectory()) {
    resultsPath = path.join(resultsPath, 'results.json')
  }
  const result = JSON.parse(fs.readFileSync(resultsPath, 'utf8'))
  const outputPath = path.resolve(output || path.join(path.dirname(resultsPath), 'report.html'))
  writeReport(result, outputPath)
  console.log(outputPath)
}

if (path.resolve(new URL(import.meta.url).pathname) === path.resolve(process.argv[1])) {
  await runReportCli(process.argv.slice(2))
}
