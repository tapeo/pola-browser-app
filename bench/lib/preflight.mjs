import { execSync } from 'node:child_process'
import os from 'node:os'

function run(command, timeout = 4000) {
  try {
    return execSync(command, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], timeout }).trim()
  } catch {
    return ''
  }
}

function isScreenLocked() {
  const output = run('ioreg -n Root -d1 -a')
  if (!output) {
    return false
  }
  const match = output.match(/CGSSessionScreenIsLocked[\s\S]{0,120}?<true\/>/)
  return Boolean(match)
}

function powerState() {
  const output = run('pmset -g ps')
  if (output.includes('AC Power')) {
    return 'ac'
  }
  if (output.includes('Battery Power')) {
    return 'battery'
  }
  return 'unknown'
}

function lowPowerMode() {
  const output = run('pmset -g')
  return /lowpowermode\s+1/.test(output)
}

function runningBrowsers() {
  const output = run('ps -axo command=')
  const names = ['Pola', 'Ardia', 'Google Chrome']
  const found = []
  for (const name of names) {
    if (output.includes(`/${name}.app/Contents/MacOS/${name}`) || output.includes(`/${name}.app/Contents/MacOS/Google Chrome`)) {
      found.push(name)
    }
  }
  return found
}

export function checkPreflight(options = {}) {
  const { strict = false, loadThreshold = 4 } = options
  const fatal = []
  const warnings = []
  if (process.platform !== 'darwin') {
    fatal.push('The benchmark suite currently supports macOS only.')
  }
  if (isScreenLocked()) {
    fatal.push('The Mac screen is locked: macOS occludes windows and timings are not comparable.')
  }
  if (powerState() === 'battery') {
    warnings.push('The Mac is on battery: connect it to power for a public run.')
  }
  if (lowPowerMode()) {
    warnings.push('Low Power Mode is on: turn it off for a public run.')
  }
  const load = os.loadavg()[0]
  if (load > loadThreshold) {
    warnings.push(`Load average ${load.toFixed(2)} is above ${loadThreshold.toFixed(1)}: the run is noisy.`)
  }
  const open = runningBrowsers()
  if (open.length > 0) {
    warnings.push(`Other browser instances are open: ${open.join(', ')}. Closing them reduces noise.`)
  }
  if (strict && warnings.length > 0) {
    fatal.push(...warnings)
  }
  return { fatal, warnings: strict ? [] : warnings, loadAverage: load }
}
