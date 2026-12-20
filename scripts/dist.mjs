#!/usr/bin/env node
import path from 'node:path'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const IDENTITY = (process.env.POLA_SIGN_IDENTITY ?? '').trim()

function fail(message) {
  console.error(`dist: ${message}`)
  process.exit(1)
}

function signingIdentity() {
  if (!IDENTITY) {
    return null
  }
  if (process.platform !== 'darwin') {
    return null
  }
  const result = spawnSync('security', ['find-identity', '-v', '-p', 'codesigning'], { encoding: 'utf8' })
  if (result.error || result.status !== 0) {
    console.warn('dist: keychain identities not readable, building ad-hoc signed')
    return null
  }
  const output = `${result.stdout ?? ''}${result.stderr ?? ''}`
  if (!output.includes(IDENTITY)) {
    console.warn(`dist: ${IDENTITY} not in the keychain, building ad-hoc signed`)
    return null
  }
  return IDENTITY
}

const identity = signingIdentity()
const args = ['exec', 'electron-builder', '--mac', '--arm64']
if (identity) {
  args.push(`-c.mac.identity=${identity}`)
  console.log(`dist: signing with ${IDENTITY}`)
}
const result = spawnSync('pnpm', args, { cwd: ROOT, stdio: 'inherit' })
if (result.error) {
  fail(`could not run pnpm: ${result.error.message}`)
}
if (result.status !== 0) {
  fail(`electron-builder exited with ${result.status}`)
}
