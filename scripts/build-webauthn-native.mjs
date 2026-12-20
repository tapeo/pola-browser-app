#!/usr/bin/env node
import fs from 'node:fs'
import path from 'node:path'
import { spawnSync } from 'node:child_process'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const SOURCE = path.join(ROOT, 'src', 'features', 'webauthn', 'native', 'webauthn_native.mm')
const OUTPUT_DIR = path.join(ROOT, 'build', 'native')
const OUTPUT = path.join(OUTPUT_DIR, 'webauthn_native.node')

if (process.platform !== 'darwin') {
  process.exit(0)
}

if (process.argv.includes('--if-missing') && fs.existsSync(OUTPUT)) {
  process.exit(0)
}

const nativeRequire = createRequire(import.meta.url)
const headers = nativeRequire('node-api-headers').include_dir
fs.mkdirSync(OUTPUT_DIR, { recursive: true })

const args = [
  '-ObjC++',
  '-std=c++20',
  '-fobjc-arc',
  '-O2',
  '-Wall',
  '-Wextra',
  '-Werror',
  '-arch',
  'arm64',
  '-mmacosx-version-min=13.0',
  '-bundle',
  '-undefined',
  'dynamic_lookup',
  '-DNAPI_VERSION=8',
  `-I${headers}`,
  SOURCE,
  '-o',
  OUTPUT,
  '-framework',
  'Foundation',
  '-framework',
  'AppKit',
  '-framework',
  'AuthenticationServices'
]

const result = spawnSync('clang++', args, { cwd: ROOT, stdio: 'inherit' })
if (result.error) {
  console.error(`[webauthn-native] clang++ failed: ${result.error.message}`)
  process.exit(1)
}
if (result.status !== 0) {
  process.exit(result.status ?? 1)
}
console.log(`[webauthn-native] built ${path.relative(ROOT, OUTPUT)}`)
