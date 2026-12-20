import fs from 'node:fs'
import path from 'node:path'
import { execFileSync, spawnSync } from 'node:child_process'

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..')
const appName = 'Pola.app'
const builtApp = path.join(root, 'release', 'mac-arm64', appName)
const applicationsDir = '/Applications'
const installPath = path.join(applicationsDir, appName)

if (process.platform !== 'darwin') {
  console.error('The install script only works on macOS.')
  process.exit(1)
}

if (!fs.existsSync(builtApp)) {
  console.error('App not found in release/mac-arm64: run pnpm app install first.')
  process.exit(1)
}

function isRunning() {
  const result = spawnSync('pgrep', ['-x', appName.replace('.app', '')])
  return result.status === 0
}

function quitApp() {
  if (!isRunning()) {
    return
  }
  spawnSync('osascript', ['-e', 'tell application "Pola" to quit'])
  const deadline = Date.now() + 5000
  while (isRunning() && Date.now() < deadline) {
    spawnSync('sleep', ['0.2'])
  }
  if (isRunning()) {
    console.error('Pola is still running: quit it and try again.')
    process.exit(1)
  }
}

const lsregisterPath = '/System/Library/Frameworks/CoreServices.framework/Frameworks/LaunchServices.framework/Support/lsregister'

function removeInstalledCopy() {
  if (!fs.existsSync(installPath)) {
    return
  }
  // Moving the old bundle aside first keeps the install working when a process
  // (Spotlight, LaunchServices, Finder) is still touching files in it and
  // rmSync stops with ENOTEMPTY.
  const backup = `${installPath}.old-${process.pid}`
  try {
    fs.renameSync(installPath, backup)
  } catch (error) {
    if (error.code === 'ENOENT') {
      return
    }
    throw error
  }
  try {
    fs.rmSync(backup, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 })
  } catch (error) {
    console.warn(`Could not remove the previous copy at ${backup}: ${error.message}`)
  }
}

function install() {
  removeInstalledCopy()
  execFileSync('ditto', [builtApp, installPath])
  spawnSync('xattr', ['-dr', 'com.apple.quarantine', installPath])
  spawnSync(lsregisterPath, ['-f', installPath], { stdio: 'inherit' })
  const verify = spawnSync('codesign', ['--verify', '--deep', '--strict', installPath], { stdio: 'inherit' })
  if (verify.status !== 0) {
    console.error('App signature is not valid after the copy.')
    process.exit(1)
  }
  const version = execFileSync('/usr/libexec/PlistBuddy', ['-c', 'Print :CFBundleShortVersionString', path.join(installPath, 'Contents', 'Info.plist')], { encoding: 'utf8' }).trim()
  console.log(`Pola ${version} installed to ${installPath}.`)
}

quitApp()
try {
  install()
} catch (error) {
  if (error.code === 'EACCES' || error.code === 'EPERM') {
    console.error(`Insufficient permissions on ${applicationsDir}: run the script with sudo.`)
    process.exit(1)
  }
  throw error
}
