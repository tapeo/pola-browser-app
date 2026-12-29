import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { parseArgs } from 'node:util'

import { derivePublicKey } from './release-manifest.mjs'

const CONFIG_DIR = path.join(os.homedir(), '.config', 'pola')
const FILE_VARIABLES = [
  'POLA_PROVISIONING_PROFILE',
  'POLA_RELEASE_ENTITLEMENTS',
  'POLA_UPDATE_SIGNING_KEY',
  'APPLE_API_KEY'
]
const BUNDLE_VARIABLES = ['POLA_PUSH_SERVER_URL']
const VMP_VARIABLES = ['EVS_ACCOUNT_NAME', 'EVS_PASSWD']
const BUILD_VARIABLES = {
  mac: [
    'POLA_PROVISIONING_PROFILE',
    'POLA_RELEASE_ENTITLEMENTS',
    'APPLE_API_KEY',
    'POLA_SIGN_IDENTITY',
    'APPLE_API_KEY_ID',
    'APPLE_API_ISSUER',
    ...BUNDLE_VARIABLES,
    ...VMP_VARIABLES
  ],
  win: [...BUNDLE_VARIABLES, ...VMP_VARIABLES],
  linux: BUNDLE_VARIABLES
}
const VERSION_PATTERN = /^\d+\.\d+\.\d+$/

export const PLATFORMS = ['win', 'mac', 'linux']

export const USAGE = `Usage: pnpm release <version> [--draft]

Runs the whole release from this checkout: updates the version and build number,
commits and pushes them to development and main, starts the GitHub workflow that
tests and builds Windows, Linux and macOS, signs and notarizes macOS, signs the
update manifest and publishes the GitHub Release. The release notes come from
release-notes/<version>.md.

Options:
  --draft         upload everything to GitHub and leave the release as a draft
  --help          show this message

Commands used by the workflow (not needed by hand):
  verify                     check version, notes and commit
  build <mac|win|linux>      build one platform into release/
  publish                    sign the manifest and upload or publish the builds`

export function parseCommand(argv) {
  const { values, positionals } = parseArgs({
    args: argv,
    allowPositionals: true,
    options: {
      draft: { type: 'boolean' },
      help: { type: 'boolean', short: 'h' }
    }
  })
  if (values.help) {
    return { command: 'help', options: values }
  }
  const [first, ...parameters] = positionals
  if (!first) {
    throw new Error('say which version to release: pnpm release 1.11.0')
  }
  if (VERSION_PATTERN.test(first)) {
    if (parameters.length > 0) {
      throw new Error(`unexpected argument: ${parameters[0]}`)
    }
    return { command: 'release', version: first, options: values }
  }
  if (first === 'verify') {
    return parseVerify(parameters, values)
  }
  if (first === 'build') {
    return parseBuild(parameters, values)
  }
  if (first === 'publish') {
    return parsePublish(parameters, values)
  }
  throw new Error(`unknown command: ${first}`)
}

function parseVerify(parameters, values) {
  if (parameters.length > 0) {
    throw new Error(`unexpected argument: ${parameters[0]}`)
  }
  if (values.draft) {
    throw new Error('the verify command does not accept --draft')
  }
  return { command: 'verify', options: values }
}

function parseBuild(parameters, values) {
  if (parameters.length !== 1 || !PLATFORMS.includes(parameters[0])) {
    throw new Error('say which platform to build: mac, win or linux')
  }
  if (values.draft) {
    throw new Error('the build command does not accept --draft')
  }
  return { command: 'build', platform: parameters[0], options: values }
}

function parsePublish(parameters, values) {
  if (parameters.length > 0) {
    throw new Error(`unexpected argument: ${parameters[0]}`)
  }
  return { command: 'publish', options: values }
}

export function requiredVariables(request) {
  if (request.command === 'release' || request.command === 'verify') {
    return ['GITHUB_TOKEN']
  }
  if (request.command === 'build') {
    return BUILD_VARIABLES[request.platform]
  }
  if (request.command === 'publish') {
    return ['POLA_UPDATE_SIGNING_KEY', 'GITHUB_TOKEN']
  }
  return []
}

export function loadConfiguration(required) {
  const file = path.join(CONFIG_DIR, 'release.env')
  if (fs.existsSync(file)) {
    process.loadEnvFile(file)
  }
  const missing = required.filter((name) => !process.env[name]?.trim())
  if (missing.length > 0) {
    throw new Error(`missing in the environment or in ${path.join(CONFIG_DIR, 'release.env')}: ${missing.join(', ')}`)
  }
  const unreadable = FILE_VARIABLES.filter((name) => {
    const value = process.env[name]?.trim()
    if (!value || value.includes('-----BEGIN')) {
      return false
    }
    return !fs.existsSync(value)
  })
  if (unreadable.length > 0) {
    throw new Error(`these variables point to a missing file: ${unreadable.join(', ')}`)
  }
  const token = process.env.GITHUB_TOKEN
  delete process.env.GITHUB_TOKEN
  delete process.env.GH_TOKEN
  return token
}

export function resolvePublicKey(env = process.env) {
  const declared = env.POLA_UPDATE_PUBLIC_KEY?.trim()
  const privateKeyPath = env.POLA_UPDATE_SIGNING_KEY?.trim()
  if (!privateKeyPath) {
    if (!declared) {
      throw new Error('set POLA_UPDATE_PUBLIC_KEY or POLA_UPDATE_SIGNING_KEY')
    }
    return declared
  }
  const derived = derivePublicKey(privateKeyPath)
  if (declared && declared !== derived) {
    throw new Error('POLA_UPDATE_PUBLIC_KEY does not belong to POLA_UPDATE_SIGNING_KEY')
  }
  return derived
}
