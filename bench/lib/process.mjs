import { execSync, spawnSync } from 'node:child_process'
import fs from 'node:fs'
import net from 'node:net'
import os from 'node:os'
import path from 'node:path'

import { sleep } from './stats.mjs'

function run(command, timeout = 5000, cwd = undefined) {
  try {
    return execSync(command, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], timeout, maxBuffer: 20 * 1024 * 1024 }).trim()
  } catch {
    return ''
  }
}

export async function getFreePort() {
  return new Promise((resolve, reject) => {
    const server = net.createServer()
    server.on('error', reject)
    server.listen(0, '127.0.0.1', () => {
      const address = server.address()
      server.close(() => {
        resolve(address.port)
      })
    })
  })
}

export function readPlistVersion(appPath) {
  const plist = path.join(appPath, 'Contents', 'Info.plist')
  if (!fs.existsSync(plist)) {
    return null
  }
  const result = spawnSync('/usr/libexec/PlistBuddy', ['-c', 'Print :CFBundleShortVersionString', plist], {
    encoding: 'utf8'
  })
  if (result.status !== 0) {
    return null
  }
  const version = result.stdout.trim()
  if (!version) {
    return null
  }
  return version
}

export async function stopBrowser(proc, dir, graceful = true) {
  if (graceful) {
    try {
      process.kill(proc.pid, 'SIGTERM')
    } catch {
    }
    const deadline = Date.now() + 3000
    while (Date.now() < deadline) {
      try {
        process.kill(proc.pid, 0)
      } catch {
        break
      }
      await sleep(50)
    }
  }
  try {
    process.kill(proc.pid, 'SIGKILL')
  } catch {
  }
  try {
    execSync(`pkill -9 -f "${dir}" 2>/dev/null || true`, { stdio: 'ignore' })
  } catch {
    await sleep(200)
    return
  }
  await sleep(200)
}

function parseTopMemory(output) {
  const footprints = new Map()
  for (const line of output.split('\n')) {
    const match = line.trim().match(/^(\d+)\s+([\d.]+)([KMGTP]?)\s*$/)
    if (!match) {
      continue
    }
    const pid = Number(match[1])
    const value = Number(match[2])
    const unit = match[3] || 'K'
    let megabytes = value
    if (unit === 'K') {
      megabytes = value / 1024
    } else if (unit === 'G') {
      megabytes = value * 1024
    } else if (unit === 'T') {
      megabytes = value * 1024 * 1024
    } else if (unit === 'P') {
      megabytes = value * 1024 * 1024 * 1024
    }
    footprints.set(pid, megabytes)
  }
  return footprints
}

export function sampleProcessTree(rootPid, dirMarker) {
  const psOutput = run('ps -axo pid=,ppid=,rss=,command=')
  const rows = []
  for (const line of psOutput.split('\n')) {
    const match = line.trim().match(/^(\d+)\s+(\d+)\s+(\d+)\s+(.*)$/)
    if (!match) {
      continue
    }
    rows.push({
      pid: Number(match[1]),
      ppid: Number(match[2]),
      rssKB: Number(match[3]),
      command: match[4]
    })
  }
  const pids = new Set([rootPid])
  let added = true
  while (added) {
    added = false
    for (const row of rows) {
      if (pids.has(row.pid)) {
        continue
      }
      if (pids.has(row.ppid) || row.command.includes(dirMarker)) {
        pids.add(row.pid)
        added = true
      }
    }
  }
  const matched = rows.filter((row) => {
    return pids.has(row.pid)
  })
  const topOutput = run('top -l 1 -stats pid,mem', 10000)
  const footprints = parseTopMemory(topOutput)
  const buckets = { main: 0, gpu: 0, utility: 0, renderer: 0, other: 0 }
  let footprintTotal = 0
  let rssTotal = 0
  for (const row of matched) {
    const footprint = footprints.get(row.pid) ?? row.rssKB / 1024
    const rss = row.rssKB / 1024
    footprintTotal += footprint
    rssTotal += rss
    if (row.pid === rootPid) {
      buckets.main += footprint
    } else if (row.command.includes('--type=gpu-process')) {
      buckets.gpu += footprint
    } else if (row.command.includes('--type=utility')) {
      buckets.utility += footprint
    } else if (row.command.includes('--type=renderer')) {
      buckets.renderer += footprint
    } else {
      buckets.other += footprint
    }
  }
  const roundedBuckets = {}
  for (const [key, value] of Object.entries(buckets)) {
    roundedBuckets[key] = Number(value.toFixed(1))
  }
  return {
    procCount: matched.length,
    physFootprintMB: Number(footprintTotal.toFixed(1)),
    rssMB: Number(rssTotal.toFixed(1)),
    breakdownMB: roundedBuckets
  }
}

export function machineInfo() {
  const memoryBytes = Number(run('sysctl -n hw.memsize')) || os.totalmem()
  return {
    platform: process.platform,
    arch: process.arch,
    hostname: os.hostname(),
    model: run('sysctl -n hw.model') || 'unknown',
    chip: run('sysctl -n machdep.cpu.brand_string') || 'unknown',
    cores: os.cpus().length,
    memoryGB: Number((memoryBytes / 1024 ** 3).toFixed(1)),
    macos: run('sw_vers -productVersion') || 'unknown',
    node: process.version,
    loadAverage: os.loadavg().map((value) => {
      return Number(value.toFixed(2))
    })
  }
}

export function gitInfo(root) {
  const commit = run('git rev-parse --short HEAD', 5000, root)
  const dirtyOutput = run('git status --porcelain', 5000, root)
  return {
    commit: commit || null,
    dirty: dirtyOutput.length > 0
  }
}

export function readCommand(command) {
  return run(command)
}
