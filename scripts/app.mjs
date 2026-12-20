#!/usr/bin/env node
import path from 'node:path'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const SCRIPTS_DIR = path.dirname(fileURLToPath(import.meta.url))
const ROOT = path.resolve(SCRIPTS_DIR, '..')
const COMMANDS = {
  install: 'install-app.mjs',
  clean: 'clean-app.mjs'
}

function usage() {
  console.log(`Usage: pnpm app <install|clean> [options]

  install  build the local app and install it into /Applications
  clean    open an isolated app copy with a fresh profile (see pnpm app clean --help)`)
}

function fail(message) {
  console.error(`app: ${message}`)
  process.exit(1)
}

function run(command, args, options = {}) {
  const result = spawnSync(command, args, { cwd: ROOT, stdio: 'inherit', ...options })
  if (result.error) {
    fail(`could not run ${command}: ${result.error.message}`)
  }
  if (result.status !== 0) {
    process.exit(result.status ?? 1)
  }
}

const [command, ...args] = process.argv.slice(2)
if (!command) {
  usage()
  process.exit(1)
}
if (command === '--help' || command === '-h') {
  usage()
  process.exit(0)
}
const script = COMMANDS[command]
if (!script) {
  console.error(`app: unknown command: ${command}`)
  usage()
  process.exit(1)
}

if (command === 'install') {
  run('pnpm', ['build'])
  run(process.execPath, [path.join(SCRIPTS_DIR, 'dist.mjs')])
}

run(process.execPath, [path.join(SCRIPTS_DIR, script), ...args])
