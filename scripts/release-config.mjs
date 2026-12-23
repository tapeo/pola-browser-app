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
const BUNDLE_VARIABLES = ['POLA_GOOGLE_CLIENT_ID', 'POLA_GOOGLE_CLIENT_SECRET', 'POLA_PUSH_SERVER_URL']
const BUILD_VARIABLES = {
  mac: [
    'POLA_PROVISIONING_PROFILE',
    'POLA_RELEASE_ENTITLEMENTS',
    'APPLE_API_KEY',
    'POLA_SIGN_IDENTITY',
    'APPLE_API_KEY_ID',
    'APPLE_API_ISSUER',
    ...BUNDLE_VARIABLES
  ],
  win: BUNDLE_VARIABLES,
  linux: BUNDLE_VARIABLES
}
const COMMAND_OPTIONS = {
  all: ['build-only', 'draft', 'local', 'prerelease', 'reuse-build', 'skip-checks'],
  verify: [],
  build: [],
  publish: ['draft', 'prerelease']
}

export const PLATFORMS = ['win', 'mac', 'linux']

export const USAGE = `Usage: pnpm release [command] [options]

Without a command, on the Mac: waits for GitHub to build Windows and Linux,
downloads them, builds, signs and notarizes the macOS app, then uploads
everything to a GitHub draft and publishes it. The version comes from
package.json, the notes from release-notes/<version>.md.

Commands (the same steps, one at a time):
  verify                     check version, notes and commit, build nothing
  build <mac|win|linux>      build one platform into release/
  publish                    sign the manifest and upload the builds in release/

Options:
  --build-only    build all three platforms here, without touching GitHub
  --draft         upload to GitHub but leave the release as a draft
  --local         build all three platforms here instead of using GitHub's
  --prerelease    publish as a pre-release instead of the latest stable release
  --reuse-build   same as the publish command
  --skip-checks   with --local or --build-only, skip typecheck, lint and tests
  --help          show this message`

export function parseCommand(argv) {
  const { values, positionals } = parseArgs({
    args: argv,
    allowPositionals: true,
    options: {
      'build-only': { type: 'boolean' },
      draft: { type: 'boolean' },
      local: { type: 'boolean' },
      prerelease: { type: 'boolean' },
      'reuse-build': { type: 'boolean' },
      'skip-checks': { type: 'boolean' },
      help: { type: 'boolean', short: 'h' }
    }
  })
  if (values.help) {
    return { command: 'help', options: values }
  }
  const [command = 'all', ...parameters] = positionals
  if (!Object.hasOwn(COMMAND_OPTIONS, command)) {
    throw new Error(`unknown command: ${command}`)
  }
  const unsupported = Object.keys(values).filter((name) => !COMMAND_OPTIONS[command].includes(name))
  if (unsupported.length > 0) {
    throw new Error(`the ${command} command does not accept --${unsupported.join(', --')}`)
  }
  if (values['build-only'] && (values.draft || values['reuse-build'])) {
    throw new Error('--build-only cannot be combined with --draft or --reuse-build')
  }
  if (values.local && values['reuse-build']) {
    throw new Error('--local cannot be combined with --reuse-build')
  }
  if (values['skip-checks'] && !values.local && !values['build-only'] && !values['reuse-build']) {
    throw new Error('--skip-checks needs --local or --build-only: GitHub runs the checks')
  }
  if (command === 'build') {
    if (parameters.length !== 1 || !PLATFORMS.includes(parameters[0])) {
      throw new Error('say which platform to build: mac, win or linux')
    }
    return { command, platform: parameters[0], options: values }
  }
  if (parameters.length > 0) {
    throw new Error(`unexpected argument: ${parameters[0]}`)
  }
  if (values['reuse-build']) {
    return { command: 'publish', options: values }
  }
  return { command, options: values }
}

export function requiredVariables({ command, platform, options }) {
  if (command === 'verify') {
    return ['GITHUB_TOKEN']
  }
  if (command === 'build') {
    return BUILD_VARIABLES[platform]
  }
  if (command === 'publish') {
    return ['POLA_UPDATE_SIGNING_KEY', 'GITHUB_TOKEN']
  }
  const required = [...BUILD_VARIABLES.mac, 'POLA_UPDATE_SIGNING_KEY']
  if (!options['build-only']) {
    required.push('GITHUB_TOKEN')
  }
  return required
}

export function loadConfiguration(required) {
  for (const name of ['release.env', 'google.env']) {
    const file = path.join(CONFIG_DIR, name)
    if (fs.existsSync(file)) {
      process.loadEnvFile(file)
    }
  }
  const missing = required.filter((name) => !process.env[name]?.trim())
  if (missing.length > 0) {
    throw new Error(`missing in the environment or in ${path.join(CONFIG_DIR, 'release.env')}: ${missing.join(', ')}`)
  }
  const unreadable = FILE_VARIABLES.filter((name) => process.env[name]?.trim() && !fs.existsSync(process.env[name]))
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
