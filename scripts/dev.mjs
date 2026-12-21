#!/usr/bin/env node
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const SCRIPTS_DIR = path.dirname(fileURLToPath(import.meta.url))
const ROOT = path.resolve(SCRIPTS_DIR, '..')
const GOOGLE_ENV_PATH = path.join(os.homedir(), '.config', 'pola', 'google.env')

export function loadGoogleEnv(file = GOOGLE_ENV_PATH) {
  if (fs.existsSync(file)) {
    process.loadEnvFile(file)
  }
}

function run(command, args) {
  const result = spawnSync(command, args, { cwd: ROOT, stdio: 'inherit' })
  if (result.error) {
    console.error(`dev: could not run ${command}: ${result.error.message}`)
    process.exit(1)
  }
  if (result.status !== 0) {
    process.exit(result.status ?? 1)
  }
}

function main() {
  loadGoogleEnv()
  run(process.execPath, [path.join(SCRIPTS_DIR, 'build-webauthn-native.mjs'), '--if-missing'])
  run(process.execPath, [path.join(SCRIPTS_DIR, 'patch-dev-app.mjs')])
  run(process.execPath, [path.join(ROOT, 'node_modules', 'electron-vite', 'bin', 'electron-vite.js'), 'dev'])
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main()
}
