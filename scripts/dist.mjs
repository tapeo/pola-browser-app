#!/usr/bin/env node
import path from 'node:path'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')

function fail(message) {
  console.error(`dist: ${message}`)
  process.exit(1)
}

function hasMacSigningIdentity(identity) {
  const result = spawnSync('security', ['find-identity', '-v', '-p', 'codesigning'], { encoding: 'utf8' })
  if (result.error || result.status !== 0) {
    console.warn('dist: keychain identities not readable, building ad-hoc signed')
    return false
  }
  const output = `${result.stdout ?? ''}${result.stderr ?? ''}`
  if (!output.includes(identity)) {
    console.warn(`dist: ${identity} not in the keychain, building ad-hoc signed`)
    return false
  }
  return true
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
  const checkMacIdentity = options.hasMacIdentity ?? hasMacSigningIdentity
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
  const identity = (env.POLA_SIGN_IDENTITY ?? '').trim()
  if (identity && hostPlatform === 'darwin' && checkMacIdentity(identity)) {
    args.push(`-c.mac.identity=${identity}`)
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
  const pnpmCmd = process.platform === 'win32' ? 'pnpm.cmd' : 'pnpm'
  const result = spawnSync(pnpmCmd, plan.args, { cwd: ROOT, stdio: 'inherit' })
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
