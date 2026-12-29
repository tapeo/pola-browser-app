import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { spawnSync } from 'node:child_process'
import { createRequire } from 'node:module'
import { fileURLToPath, pathToFileURL } from 'node:url'

import { APPIMAGE_RELEASE_NAME, ensureZsyncSha1, writeAppImageUpdateInfo } from './appimage-update.mjs'
import { buildDistArgs } from './dist.mjs'
import { resolveCommand } from './run-command.mjs'
import { verifyVmp } from './vmp.mjs'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const FEED_URL = 'https://polabrowser.com/updates/v1'
const ELECTRON_MIRROR = 'https://github.com/castlabs/electron-releases/releases/download/'
export const SYNC_AUTH_URL = 'https://polabrowser.com/api/oauth/google'
const CREDENTIAL_MARKERS = ['GOCSPX-', '.apps.googleusercontent.com']

export function run(command, args, options = {}) {
  const invocation = resolveCommand(command, args)
  const result = spawnSync(invocation.command, invocation.args, { cwd: ROOT, stdio: 'inherit', ...options })
  if (result.error) {
    throw new Error(`could not run ${command}: ${result.error.message}`)
  }
  if (result.status !== 0) {
    throw new Error(`${command} ${args[0]} exited with ${result.status}`)
  }
}

export function capture(command, args) {
  const result = spawnSync(command, args, { cwd: ROOT, encoding: 'utf8' })
  if (result.error) {
    throw new Error(`could not run ${command}: ${result.error.message}`)
  }
  if (result.status !== 0) {
    throw new Error(`${command} ${args[0]} failed: ${result.stderr || result.stdout}`)
  }
  return result.stdout.trim()
}

export function platformArtifactNames(version) {
  return {
    mac: { zip: `Pola-${version}-arm64-mac.zip`, dmg: `Pola-${version}-arm64.dmg` },
    win: { windows: `Pola-${version}-x64-Setup.exe` },
    linux: {
      deb: `Pola-${version}-x64.deb`,
      rpm: `Pola-${version}-x64.rpm`,
      appImage: `Pola-${version}-x64.AppImage`,
      appImageZsync: `Pola-${version}-x64.AppImage.zsync`
    }
  }
}

export function artifactNames(version) {
  const { mac, win, linux } = platformArtifactNames(version)
  return { ...mac, ...win, ...linux }
}

function bundle(feed, { buildVersion, publicKey }) {
  run('pnpm', ['build'], {
    env: {
      ...process.env,
      POLA_UPDATE_FEED_URL: `${FEED_URL}/${feed}/latest.json`,
      POLA_UPDATE_PUBLIC_KEY: publicKey,
      POLA_BUILD_VERSION: String(buildVersion),
      POLA_SYNC_AUTH_URL: SYNC_AUTH_URL
    }
  })
}

export function assertReleaseBundle(asar, feed, publicKey) {
  const contents = fs.readFileSync(asar)
  const expected = [`${FEED_URL}/${feed}/latest.json`, publicKey, SYNC_AUTH_URL]
  if (!expected.every((value) => contents.includes(value))) {
    throw new Error('the packaged app lacks the update or sign-in settings: another build replaced out/, run the release again')
  }
  if (CREDENTIAL_MARKERS.some((marker) => contents.includes(marker))) {
    throw new Error('the packaged app contains Google credentials: it must not be released')
  }
}

async function downloadElectronFor(platform, arch = 'x64') {
  const electronManifest = createRequire(import.meta.url).resolve('electron/package.json')
  const electronRequire = createRequire(electronManifest)
  const { downloadArtifact } = await import(pathToFileURL(electronRequire.resolve('@electron/get')))
  return downloadArtifact({
    version: electronRequire('./package.json').version,
    artifactName: 'electron',
    platform,
    arch,
    mirrorOptions: { mirror: ELECTRON_MIRROR },
    checksums: electronRequire('./checksums.json')
  })
}

export async function buildWindows({ version, buildVersion, publicKey, outputDir }) {
  const installer = path.join(outputDir, artifactNames(version).windows)
  fs.rmSync(installer, { force: true })
  const electronZip = await downloadElectronFor('win32')
  bundle('win-x64', { buildVersion, publicKey })
  const plan = buildDistArgs({ argv: ['--win'] })
  run('pnpm', [
    ...plan.args,
    '--publish',
    'never',
    `-c.electronDist=${electronZip}`,
    `-c.directories.output=${outputDir}`
  ])
  if (!fs.existsSync(installer)) {
    throw new Error(`electron-builder did not create ${installer}`)
  }
  assertReleaseBundle(path.join(outputDir, 'win-unpacked', 'resources', 'app.asar'), 'win-x64', publicKey)
  verifyVmp(path.join(outputDir, 'win-unpacked'))
  return plan.signingMode
}

export async function buildLinux({ version, buildVersion, publicKey, outputDir }) {
  const names = platformArtifactNames(version).linux
  const files = Object.values(names).map((name) => path.join(outputDir, name))
  for (const file of files) {
    fs.rmSync(file, { force: true })
  }
  const electronZip = await downloadElectronFor('linux')
  bundle('linux-x64', { buildVersion, publicKey })
  const plan = buildDistArgs({ argv: ['--linux'] })
  run('pnpm', [
    ...plan.args,
    '--publish',
    'never',
    `-c.electronDist=${electronZip}`,
    `-c.directories.output=${outputDir}`
  ])
  const packages = [names.deb, names.rpm, names.appImage].map((name) => path.join(outputDir, name))
  const missing = packages.filter((file) => !fs.existsSync(file))
  if (missing.length > 0) {
    throw new Error(`electron-builder did not create ${missing.join(', ')}`)
  }
  assertReleaseBundle(path.join(outputDir, 'linux-unpacked', 'resources', 'app.asar'), 'linux-x64', publicKey)
  const appImage = path.join(outputDir, names.appImage)
  const zsync = path.join(outputDir, names.appImageZsync)
  writeAppImageUpdateInfo(appImage)
  run('zsyncmake', ['-u', APPIMAGE_RELEASE_NAME, '-f', APPIMAGE_RELEASE_NAME, '-o', zsync, appImage])
  ensureZsyncSha1(zsync, appImage)
  return plan.signingMode
}

export function notaryArgs() {
  return [
    '--key',
    process.env.APPLE_API_KEY,
    '--key-id',
    process.env.APPLE_API_KEY_ID,
    '--issuer',
    process.env.APPLE_API_ISSUER,
    '--output-format',
    'json'
  ]
}

function notarize(filePath) {
  const result = JSON.parse(capture('xcrun', ['notarytool', 'submit', filePath, '--wait', ...notaryArgs()]))
  if (result.status !== 'Accepted') {
    const log = capture('xcrun', ['notarytool', 'log', result.id, ...notaryArgs()])
    throw new Error(`Apple answered "${result.status}" for ${path.basename(filePath)}: ${log}`)
  }
}

export function verifyMacApp(app, { version, buildVersion }) {
  run('codesign', ['--verify', '--deep', '--strict', app])
  run('xcrun', ['stapler', 'validate', app])
  run('spctl', ['--assess', '--type', 'execute', app])
  const infoPlist = path.join(app, 'Contents', 'Info.plist')
  const builtVersion = capture('plutil', ['-extract', 'CFBundleShortVersionString', 'raw', infoPlist])
  const builtNumber = capture('plutil', ['-extract', 'CFBundleVersion', 'raw', infoPlist])
  if (builtVersion !== version || builtNumber !== String(buildVersion)) {
    throw new Error(`the app is ${builtVersion} (${builtNumber}), expected ${version} (${buildVersion})`)
  }
}

export function verifyMacDiskImage(dmg) {
  run('xcrun', ['stapler', 'validate', dmg])
  run('spctl', ['--assess', '--type', 'open', '--context', 'context:primary-signature', dmg])
}

export function createDiskImage(app, dmg) {
  const stage = fs.mkdtempSync(path.join(os.tmpdir(), 'pola-dmg-'))
  try {
    run('ditto', [app, path.join(stage, 'Pola.app')])
    fs.symlinkSync('/Applications', path.join(stage, 'Applications'))
    run('hdiutil', ['create', '-volname', 'Pola', '-srcfolder', stage, '-ov', '-format', 'UDZO', dmg])
  } finally {
    fs.rmSync(stage, { recursive: true, force: true })
  }
}

export function archiveApp(app, zip) {
  run('ditto', ['-c', '-k', '--sequesterRsrc', '--keepParent', app, zip])
}

function packMacApp(outputDir, electronZip) {
  const { POLA_SIGN_IDENTITY, POLA_RELEASE_ENTITLEMENTS, POLA_PROVISIONING_PROFILE } = process.env
  run('pnpm', [
    'exec',
    'electron-builder',
    '--mac',
    '--arm64',
    '--dir',
    '--publish',
    'never',
    `-c.electronDist=${electronZip}`,
    `-c.mac.identity=${POLA_SIGN_IDENTITY.replace('Developer ID Application: ', '')}`,
    '-c.mac.hardenedRuntime=true',
    `-c.mac.entitlements=${POLA_RELEASE_ENTITLEMENTS}`,
    `-c.mac.entitlementsInherit=${path.join(ROOT, 'resources', 'entitlements.mac.plist')}`,
    `-c.mac.provisioningProfile=${POLA_PROVISIONING_PROFILE}`,
    '-c.mac.notarize=false',
    `-c.directories.output=${outputDir}`
  ])
  return path.join(outputDir, 'mac-arm64', 'Pola.app')
}

export async function buildMac({ version, buildVersion, publicKey, outputDir }) {
  const names = artifactNames(version)
  const zip = path.join(outputDir, names.zip)
  const dmg = path.join(outputDir, names.dmg)
  fs.rmSync(zip, { force: true })
  fs.rmSync(dmg, { force: true })

  const electronZip = await downloadElectronFor('darwin', 'arm64')
  bundle('mac-arm64', { buildVersion, publicKey })
  const app = packMacApp(outputDir, electronZip)
  assertReleaseBundle(path.join(app, 'Contents', 'Resources', 'app.asar'), 'mac-arm64', publicKey)
  verifyVmp(path.dirname(app))

  archiveApp(app, zip)
  notarize(zip)
  run('xcrun', ['stapler', 'staple', app])
  verifyMacApp(app, { version, buildVersion })
  fs.rmSync(zip)
  archiveApp(app, zip)

  createDiskImage(app, dmg)
  run('codesign', ['--force', '--timestamp', '--sign', process.env.POLA_SIGN_IDENTITY, dmg])
  notarize(dmg)
  run('xcrun', ['stapler', 'staple', dmg])
  verifyMacDiskImage(dmg)
}
