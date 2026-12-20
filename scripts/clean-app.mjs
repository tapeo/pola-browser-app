#!/usr/bin/env node
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const RELEASE_DIR = path.join(ROOT, 'release')
const CLEAN_ROOT = path.join(os.homedir(), 'Library', 'Application Support', 'Pola Clean')
const CLEAN_APP = path.join(CLEAN_ROOT, 'Pola.app')
const CLEAN_DATA = path.join(CLEAN_ROOT, 'profile')

function fail(message) {
  console.error(`clean-app: ${message}`)
  process.exit(1)
}

function usage() {
  console.log(`Usage: node scripts/clean-app.mjs [options]

Opens Pola from an isolated app copy with a separate user data directory.
The installed Pola and ~/Library/Application Support/Pola are left untouched.

Options:
  --app <path>   app bundle to copy (default: release/mac-arm64/Pola.app, latest
                 release/Pola-*-arm64.dmg, or /Applications/Pola.app)
  --dmg <path>   DMG to mount and copy Pola.app from
  --keep         reuse the clean profile from the previous run
  --help         show this message

Paths:
  app copy    ${CLEAN_APP}
  clean data  ${CLEAN_DATA}`)
}

function parseArgs(argv) {
  const options = { app: null, dmg: null, keep: false, help: false }
  const args = [...argv]
  while (args.length > 0) {
    const arg = args.shift()
    if (arg === '--help' || arg === '-h') {
      options.help = true
    } else if (arg === '--keep') {
      options.keep = true
    } else if (arg === '--app' || arg === '--dmg') {
      const value = args.shift()
      if (!value) {
        fail(`missing value for ${arg}`)
      }
      if (arg === '--app') {
        options.app = value
      } else {
        options.dmg = value
      }
    } else if (arg.startsWith('--app=') || arg.startsWith('--dmg=')) {
      const index = arg.indexOf('=')
      const value = arg.slice(index + 1)
      if (!value) {
        fail('missing value')
      }
      if (arg.startsWith('--app=')) {
        options.app = value
      } else {
        options.dmg = value
      }
    } else {
      fail(`unknown option: ${arg}`)
    }
  }
  return options
}

function latestReleaseDmg() {
  if (!fs.existsSync(RELEASE_DIR)) {
    return null
  }
  const matches = fs
    .readdirSync(RELEASE_DIR)
    .filter((name) => /^Pola-\d+\.\d+\.\d+(-[0-9A-Za-z.-]+)?-arm64\.dmg$/.test(name))
    .map((name) => path.join(RELEASE_DIR, name))
    .sort((left, right) => fs.statSync(right).mtimeMs - fs.statSync(left).mtimeMs)
  if (matches.length === 0) {
    return null
  }
  return matches[0]
}

function defaultSource() {
  const builtApp = path.join(RELEASE_DIR, 'mac-arm64', 'Pola.app')
  if (fs.existsSync(builtApp)) {
    return { app: builtApp }
  }
  const dmg = latestReleaseDmg()
  if (dmg) {
    return { dmg }
  }
  const installedApp = '/Applications/Pola.app'
  if (fs.existsSync(installedApp)) {
    return { app: installedApp }
  }
  fail('no app found: run pnpm app install first or pass --app or --dmg')
}

function isCleanInstanceRunning() {
  const result = spawnSync('ps', ['-axo', 'command='], { encoding: 'utf8' })
  if (result.status !== 0) {
    return false
  }
  const executable = path.join(CLEAN_APP, 'Contents', 'MacOS', 'Pola')
  return result.stdout.split('\n').some((line) => line.startsWith(executable))
}

function copyApp(sourceApp) {
  if (!fs.existsSync(sourceApp)) {
    fail(`app not found: ${sourceApp}`)
  }
  fs.rmSync(CLEAN_APP, { recursive: true, force: true })
  const result = spawnSync('ditto', [sourceApp, CLEAN_APP], { stdio: 'inherit' })
  if (result.status !== 0) {
    fail(`could not copy ${sourceApp}`)
  }
}

function copyAppFromDmg(dmgPath) {
  if (!fs.existsSync(dmgPath)) {
    fail(`DMG not found: ${dmgPath}`)
  }
  const mountPoint = fs.mkdtempSync(path.join(os.tmpdir(), 'pola-clean-dmg-'))
  const attach = spawnSync('hdiutil', ['attach', dmgPath, '-nobrowse', '-readonly', '-mountpoint', mountPoint], {
    stdio: 'pipe',
    encoding: 'utf8'
  })
  if (attach.status !== 0) {
    fs.rmSync(mountPoint, { recursive: true, force: true })
    fail(`could not mount ${dmgPath}: ${attach.stderr.trim()}`)
  }
  try {
    copyApp(path.join(mountPoint, 'Pola.app'))
  } finally {
    spawnSync('hdiutil', ['detach', mountPoint, '-quiet'], { stdio: 'ignore' })
    fs.rmSync(mountPoint, { recursive: true, force: true })
  }
}

function prepareProfile(keep) {
  if (keep) {
    fs.mkdirSync(CLEAN_DATA, { recursive: true })
    return
  }
  fs.rmSync(CLEAN_DATA, { recursive: true, force: true })
  fs.mkdirSync(CLEAN_DATA, { recursive: true })
}

const options = parseArgs(process.argv.slice(2))
if (options.help) {
  usage()
  process.exit(0)
}
if (process.platform !== 'darwin') {
  fail('this script only works on macOS')
}
if (isCleanInstanceRunning()) {
  fail('the clean Pola copy is already running: quit it before launching again')
}

fs.mkdirSync(CLEAN_ROOT, { recursive: true })

let source
if (options.app) {
  source = { app: path.resolve(options.app) }
} else if (options.dmg) {
  source = { dmg: path.resolve(options.dmg) }
} else {
  source = defaultSource()
}

if (source.dmg) {
  copyAppFromDmg(source.dmg)
  console.log(`Source: ${source.dmg}`)
} else {
  copyApp(source.app)
  console.log(`Source: ${source.app}`)
}

prepareProfile(options.keep)

const launch = spawnSync('open', ['-n', '--env', `POLA_USER_DATA=${CLEAN_DATA}`, CLEAN_APP], { stdio: 'inherit' })
if (launch.status !== 0) {
  fail('could not launch the clean app copy')
}

console.log(`App copy: ${CLEAN_APP}`)
console.log(`Clean data: ${CLEAN_DATA}`)
if (!options.keep) {
  console.log('Fresh profile: onboarding starts from scratch (use --keep to reuse this profile).')
}
console.log('Keychain and macOS permissions are still shared with your user; use a separate macOS user for a fully clean install test.')
