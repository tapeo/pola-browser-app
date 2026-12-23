#!/usr/bin/env node
import path from 'node:path'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

import { resolveCommand } from './run-command.mjs'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')

function fail(message) {
  console.error(`dist: ${message}`)
  process.exit(1)
}

const DEVELOPER_ID_PATTERN = /"(Developer ID Application: [^"]+)"/g

// Returns the codesigning identities listed by `security`, or null when the keychain cannot be read.
export function readCodesigningIdentities() {
  const result = spawnSync('security', ['find-identity', '-v', '-p', 'codesigning'], { encoding: 'utf8' })
  if (result.error || result.status !== 0) {
    return null
  }
  return `${result.stdout ?? ''}${result.stderr ?? ''}`
}

// electron-builder rejects the "Developer ID Application:" prefix and picks the certificate itself.
export function toBuilderIdentity(name) {
  return name.replace(/^Developer ID Application:\s*/, '')
}

// Distinct "Developer ID Application" names; the same certificate can be listed more than once.
export function listDeveloperIdNames(output) {
  return [...new Set([...output.matchAll(DEVELOPER_ID_PATTERN)].map((match) => match[1]))]
}

// POLA_SIGN_IDENTITY wins when set ('-' forces ad-hoc). Otherwise the single Developer ID
// Application certificate in the keychain is used, so a plain `pnpm app install` keeps a
// stable signature for the "Pola Safe Storage" keychain item.
function resolveMacIdentity(env, readOutput) {
  const requested = (env.POLA_SIGN_IDENTITY ?? '').trim()
  if (requested === '-') {
    return null
  }
  const output = readOutput()
  if (output === null) {
    console.warn('dist: keychain identities not readable, building ad-hoc signed')
    return null
  }
  if (requested) {
    if (output.includes(requested)) {
      return requested
    }
    console.warn(`dist: ${requested} not in the keychain, building ad-hoc signed`)
    return null
  }
  const names = listDeveloperIdNames(output)
  if (names.length === 1) {
    return names[0]
  }
  if (names.length > 1) {
    console.warn(
      `dist: several Developer ID Application identities found (${names.join('; ')}), set POLA_SIGN_IDENTITY to pick one; building ad-hoc signed`
    )
    return null
  }
  console.warn('dist: no Developer ID Application identity in the keychain, building ad-hoc signed')
  return null
}

function parseDistCli(argv, hostPlatform) {
  let target = 'darwin'
  if (hostPlatform === 'win32') {
    target = 'win32'
  } else if (hostPlatform === 'linux') {
    target = 'linux'
  }
  let arch = null
  for (let index = 0; index < argv.length; index += 1) {
    const token = argv[index]
    if (token === '--win' || token === '--windows') {
      target = 'win32'
      continue
    }
    if (token === '--mac' || token === '--darwin') {
      target = 'darwin'
      continue
    }
    if (token === '--linux') {
      target = 'linux'
      continue
    }
    if (token.startsWith('--arch=')) {
      arch = token.slice('--arch='.length).trim()
      continue
    }
    if (token === '--arch' && argv[index + 1]) {
      arch = argv[index + 1].trim()
      index += 1
    }
  }
  const resolvedArch = arch || (target === 'darwin' ? 'arm64' : 'x64')
  return { target, arch: resolvedArch }
}

export function buildDistArgs(options = {}) {
  const hostPlatform = options.hostPlatform ?? process.platform
  const env = options.env ?? process.env
  const argv = options.argv ?? process.argv.slice(2)
  const readIdentities = options.readIdentities ?? readCodesigningIdentities
  const { target, arch } = parseDistCli(argv, hostPlatform)

  if (target === 'win32') {
    const args = ['exec', 'electron-builder', '--win', `--${arch}`]
    const azureEndpoint = (env.AZURE_SIGN_ENDPOINT ?? '').trim()
    const azureAccount = (env.AZURE_SIGN_ACCOUNT ?? '').trim()
    const azureProfile = (env.AZURE_SIGN_CERT_PROFILE ?? '').trim()
    const azurePublisher = (env.AZURE_SIGN_PUBLISHER ?? '').trim()
    const azureTimestamp = (env.AZURE_SIGN_TIMESTAMP_URL ?? '').trim()

    if (azureEndpoint && azureAccount && azureProfile && azurePublisher) {
      args.push(
        '-c.win.signtoolOptions=null',
        `-c.win.azureSignOptions.endpoint=${azureEndpoint}`,
        `-c.win.azureSignOptions.codeSigningAccountName=${azureAccount}`,
        `-c.win.azureSignOptions.certificateProfileName=${azureProfile}`,
        `-c.win.azureSignOptions.publisherName=${azurePublisher}`
      )
      if (azureTimestamp) {
        args.push(`-c.win.azureSignOptions.timestampRfc3161=${azureTimestamp}`)
      }
      return { target, arch, args, signingMode: 'azure' }
    }
    const hasPfx = Boolean((env.WIN_CSC_LINK ?? env.CSC_LINK ?? '').trim())
    if (hasPfx) {
      return { target, arch, args, signingMode: 'pfx' }
    }
    return { target, arch, args, signingMode: 'unsigned' }
  }

  if (target === 'linux') {
    return { target, arch, args: ['exec', 'electron-builder', '--linux', `--${arch}`], signingMode: 'unsigned' }
  }

  const args = ['exec', 'electron-builder', '--mac', `--${arch}`]
  const identity = hostPlatform === 'darwin' ? resolveMacIdentity(env, readIdentities) : null
  if (identity) {
    args.push(`-c.mac.identity=${toBuilderIdentity(identity)}`)
    return { target, arch, args, signingMode: 'developer-id', identity }
  }
  return { target, arch, args, signingMode: 'adhoc' }
}

export function main() {
  const plan = buildDistArgs()
  if (plan.signingMode === 'developer-id') {
    console.log(`dist: signing macOS build with ${plan.identity}`)
  } else if (plan.signingMode === 'azure') {
    console.log('dist: signing Windows build with Azure Trusted Signing')
  } else if (plan.signingMode === 'pfx') {
    console.log('dist: signing Windows build with SignTool certificate')
  } else if (plan.signingMode === 'unsigned' && plan.target === 'win32') {
    console.warn('dist: no Windows signing credentials configured, building unsigned NSIS installer')
  }
  const invocation = resolveCommand('pnpm', plan.args)
  const result = spawnSync(invocation.command, invocation.args, { cwd: ROOT, stdio: 'inherit' })
  if (result.error) {
    fail(`could not run pnpm: ${result.error.message}`)
  }
  if (result.status !== 0) {
    fail(`electron-builder exited with ${result.status}`)
  }
}

const isEntrypoint = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)
if (isEntrypoint) {
  main()
}
