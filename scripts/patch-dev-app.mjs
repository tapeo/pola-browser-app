#!/usr/bin/env node
import crypto from 'node:crypto'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { execFileSync, spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
export const APP_NAME = 'Pola Dev'
export const DEFAULT_BUNDLE_ID = 'com.polabrowser.pola'
export const FALLBACK_BUNDLE_ID = 'com.polabrowser.pola.dev'
export const SIGNED_BUNDLE_ID = (process.env.POLA_BUNDLE_ID ?? '').trim() || DEFAULT_BUNDLE_ID
export const IDENTITY = (process.env.POLA_SIGN_IDENTITY ?? '').trim()
export const TEAM_ID = (process.env.POLA_TEAM_ID ?? '').trim()
export const EXPECTED_APP_ID = TEAM_ID && SIGNED_BUNDLE_ID ? `${TEAM_ID}.${SIGNED_BUNDLE_ID}` : ''

const HELPER_ENTITLEMENTS = path.join(ROOT, 'resources', 'entitlements.mac.plist')
const RELEASE_ENTITLEMENTS = expandHome(process.env.POLA_RELEASE_ENTITLEMENTS ?? '')
  ? path.resolve(expandHome(process.env.POLA_RELEASE_ENTITLEMENTS ?? ''))
  : ''
const NATIVE_ADDON = path.join(ROOT, 'build', 'native', 'webauthn_native.node')

export function parseEnvText(text) {
  const values = {}
  for (const line of String(text ?? '').split(/\r?\n/)) {
    const trimmed = line.trim()
    if (!trimmed || trimmed.startsWith('#')) {
      continue
    }
    const index = trimmed.indexOf('=')
    if (index < 0) {
      continue
    }
    const key = trimmed.slice(0, index).trim()
    let value = trimmed.slice(index + 1).trim()
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
      value = value.slice(1, -1)
    }
    if (key) {
      values[key] = value
    }
  }
  return values
}

export function expandHome(value, homeDir = os.homedir()) {
  const trimmed = String(value ?? '').trim()
  if (!trimmed) {
    return ''
  }
  if (trimmed === '~') {
    return homeDir
  }
  if (trimmed.startsWith('~/')) {
    return path.join(homeDir, trimmed.slice(2))
  }
  return trimmed
}

export function extractIdentityHash(findIdentityOutput, identityName = IDENTITY) {
  for (const line of String(findIdentityOutput ?? '').split(/\r?\n/)) {
    const match = /\b([0-9A-F]{40})\s+"([^"]+)"/.exec(line)
    if (match && match[2] === identityName) {
      return match[1]
    }
  }
  return null
}

function readPlistXmlString(plistXml, key) {
  const escaped = key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  const match = new RegExp(`<key>\\s*${escaped}\\s*<\\/key>\\s*<string>([^<]*)<\\/string>`).exec(plistXml)
  return match ? match[1].trim() : null
}

function hasPlistXmlTrue(plistXml, key) {
  const escaped = key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  return new RegExp(`<key>\\s*${escaped}\\s*<\\/key>\\s*<true\\s*\\/>`).test(plistXml)
}

export function validateProvisioningProfileXml(plistXml, expectedAppId = EXPECTED_APP_ID) {
  const text = String(plistXml ?? '')
  const appId =
    readPlistXmlString(text, 'com.apple.application-identifier') ??
    readPlistXmlString(text, 'application-identifier')
  if (appId !== expectedAppId) {
    return {
      ok: false,
      reason: `provisioning profile application-identifier is ${appId ?? 'missing'}, expected ${expectedAppId}`
    }
  }
  if (!hasPlistXmlTrue(text, 'com.apple.developer.web-browser.public-key-credential')) {
    return {
      ok: false,
      reason: 'provisioning profile lacks com.apple.developer.web-browser.public-key-credential'
    }
  }
  if (!hasPlistXmlTrue(text, 'ProvisionsAllDevices')) {
    return {
      ok: false,
      reason: 'provisioning profile is not a Developer ID profile (ProvisionsAllDevices missing)'
    }
  }
  return { ok: true, reason: null }
}

export function hasSignedEntitlements(entitlementsXml, expectedAppId = EXPECTED_APP_ID) {
  const text = String(entitlementsXml ?? '')
  return (
    readPlistXmlString(text, 'com.apple.application-identifier') === expectedAppId &&
    hasPlistXmlTrue(text, 'com.apple.developer.web-browser.public-key-credential')
  )
}

export function isKeychainUnlockedOutput(status, combinedOutput) {
  if (status !== 0) {
    return false
  }
  return !/User interaction is not allowed|keychainLocked/i.test(String(combinedOutput ?? ''))
}

function capture(command, args) {
  const result = spawnSync(command, args, { encoding: 'utf8' })
  return {
    status: result.status,
    error: result.error,
    stdout: String(result.stdout ?? ''),
    stderr: String(result.stderr ?? ''),
    output: `${result.stdout ?? ''}${result.stderr ?? ''}`.trim()
  }
}

function sha256File(filePath) {
  if (!filePath || !fs.existsSync(filePath)) {
    return null
  }
  return crypto.createHash('sha256').update(fs.readFileSync(filePath)).digest('hex')
}

function readStringKey(plistPath, key) {
  const result = capture('/usr/bin/plutil', ['-extract', key, 'raw', plistPath])
  if (result.error || result.status !== 0) {
    return null
  }
  return result.stdout.trim()
}

function setStringKey(plistPath, key, value) {
  const exists = spawnSync('/usr/bin/plutil', ['-extract', key, 'raw', plistPath], { encoding: 'utf8' })
  execFileSync('/usr/bin/plutil', [exists.status === 0 ? '-replace' : '-insert', key, '-string', value, plistPath])
}

function copyIcon(bundlePath, sourceIcon) {
  const targetIcon = path.join(bundlePath, 'Contents', 'Resources', 'electron.icns')
  if (fs.existsSync(targetIcon) && fs.existsSync(sourceIcon)) {
    fs.copyFileSync(sourceIcon, targetIcon)
  }
}

function copyIcons(appBundle, sourceIcon) {
  copyIcon(appBundle, sourceIcon)
  const frameworksDir = path.join(appBundle, 'Contents', 'Frameworks')
  if (fs.existsSync(frameworksDir)) {
    for (const entry of fs.readdirSync(frameworksDir)) {
      if (entry.endsWith('.app')) {
        copyIcon(path.join(frameworksDir, entry), sourceIcon)
      }
    }
  }
}

function inspectSignature(targetPath) {
  const info = capture('/usr/bin/codesign', ['-dvvv', targetPath])
  if (info.error || info.status !== 0) {
    return { valid: false, adhoc: false, teamMatch: false, runtime: false }
  }
  const text = info.output
  return {
    valid: true,
    adhoc: text.includes('Signature=adhoc'),
    teamMatch: Boolean(TEAM_ID) && text.includes(`TeamIdentifier=${TEAM_ID}`),
    runtime: /flags=0x[0-9a-f]+\(runtime\)/i.test(text)
  }
}

function isAlreadySignedDevApp(appBundle, infoPlist, sourceIcon, profilePath) {
  if (
    readStringKey(infoPlist, 'CFBundleName') !== APP_NAME ||
    readStringKey(infoPlist, 'CFBundleDisplayName') !== APP_NAME ||
    readStringKey(infoPlist, 'CFBundleIdentifier') !== SIGNED_BUNDLE_ID
  ) {
    return false
  }
  const targetIcon = path.join(appBundle, 'Contents', 'Resources', 'electron.icns')
  if (fs.existsSync(sourceIcon) && fs.existsSync(targetIcon)) {
    if (sha256File(sourceIcon) !== sha256File(targetIcon)) {
      return false
    }
  }
  const embeddedProfile = path.join(appBundle, 'Contents', 'embedded.provisionprofile')
  if (!fs.existsSync(embeddedProfile)) {
    return false
  }
  if (profilePath && sha256File(embeddedProfile) !== sha256File(profilePath)) {
    return false
  }
  const sig = inspectSignature(appBundle)
  if (!sig.valid || !sig.teamMatch || !sig.runtime) {
    return false
  }
  const ent = capture('/usr/bin/codesign', ['-d', '--entitlements', ':-', appBundle])
  if (ent.error || ent.status !== 0 || !hasSignedEntitlements(ent.stdout || ent.output)) {
    return false
  }
  const verify = capture('/usr/bin/codesign', ['--verify', '--deep', '--strict', appBundle])
  return !verify.error && verify.status === 0
}

function isRegularExecutable(filePath) {
  try {
    const stat = fs.lstatSync(filePath)
    if (!stat.isFile() || stat.isSymbolicLink()) {
      return false
    }
    return (stat.mode & 0o111) !== 0
  } catch {
    return false
  }
}

function collectFrameworkLeafTargets(frameworkPath) {
  const targets = []
  const versionsDir = path.join(frameworkPath, 'Versions')
  if (!fs.existsSync(versionsDir)) {
    return targets
  }
  for (const versionEntry of fs.readdirSync(versionsDir, { withFileTypes: true })) {
    if (versionEntry.isSymbolicLink() || !versionEntry.isDirectory()) {
      continue
    }
    const versionRoot = path.join(versionsDir, versionEntry.name)
    const libsDir = path.join(versionRoot, 'Libraries')
    if (fs.existsSync(libsDir)) {
      for (const libEntry of fs.readdirSync(libsDir, { withFileTypes: true })) {
        if (libEntry.isSymbolicLink() || !libEntry.isFile()) {
          continue
        }
        if (/\.(dylib|so|node)$/i.test(libEntry.name)) {
          targets.push(path.join(libsDir, libEntry.name))
        }
      }
    }
    const helpersDir = path.join(versionRoot, 'Helpers')
    if (fs.existsSync(helpersDir)) {
      for (const helperEntry of fs.readdirSync(helpersDir, { withFileTypes: true })) {
        const full = path.join(helpersDir, helperEntry.name)
        if (isRegularExecutable(full)) {
          targets.push(full)
        }
      }
    }
    const shipIt = path.join(versionRoot, 'Resources', 'ShipIt')
    if (isRegularExecutable(shipIt)) {
      targets.push(shipIt)
    }
  }
  return targets
}

function codesignTarget(identityHash, targetPath, entitlementsPath = null) {
  const args = ['--force', '--options', 'runtime', '--timestamp=none', '--sign', identityHash]
  if (entitlementsPath) {
    args.push('--entitlements', entitlementsPath)
  }
  args.push(targetPath)
  const result = capture('/usr/bin/codesign', args)
  if (result.error || result.status !== 0) {
    throw new Error(`codesign failed for ${path.basename(targetPath)}: ${result.output || result.error?.message || 'unknown error'}`)
  }
}

function signNativeAddonIfNeeded(identityHash) {
  if (!fs.existsSync(NATIVE_ADDON)) {
    return
  }
  const sig = inspectSignature(NATIVE_ADDON)
  if (sig.valid && sig.teamMatch && sig.runtime) {
    const verify = capture('/usr/bin/codesign', ['--verify', '--strict', NATIVE_ADDON])
    if (!verify.error && verify.status === 0) {
      return
    }
  }
  codesignTarget(identityHash, NATIVE_ADDON)
}

function signDevBundle(appBundle, infoPlist, sourceIcon, profilePath, identityHash) {
  setStringKey(infoPlist, 'CFBundleName', APP_NAME)
  setStringKey(infoPlist, 'CFBundleDisplayName', APP_NAME)
  setStringKey(infoPlist, 'CFBundleIdentifier', SIGNED_BUNDLE_ID)
  copyIcons(appBundle, sourceIcon)
  fs.copyFileSync(profilePath, path.join(appBundle, 'Contents', 'embedded.provisionprofile'))

  const frameworksDir = path.join(appBundle, 'Contents', 'Frameworks')
  if (fs.existsSync(frameworksDir)) {
    const entries = fs.readdirSync(frameworksDir)
    for (const entry of entries) {
      if (entry.endsWith('.framework')) {
        const frameworkPath = path.join(frameworksDir, entry)
        for (const leaf of collectFrameworkLeafTargets(frameworkPath)) {
          codesignTarget(identityHash, leaf)
        }
        codesignTarget(identityHash, frameworkPath)
      }
    }
    for (const entry of entries) {
      if (entry.endsWith('.app')) {
        codesignTarget(identityHash, path.join(frameworksDir, entry), HELPER_ENTITLEMENTS)
      }
    }
  }

  codesignTarget(identityHash, appBundle, RELEASE_ENTITLEMENTS)
  const verify = capture('/usr/bin/codesign', ['--verify', '--deep', '--strict', appBundle])
  if (verify.error || verify.status !== 0) {
    throw new Error(`codesign verification failed: ${verify.output}`)
  }
  signNativeAddonIfNeeded(identityHash)
}

function applyUnsignedFallback(appBundle, infoPlist, sourceIcon, reason) {
  const prevSig = inspectSignature(appBundle)
  const embeddedProfile = path.join(appBundle, 'Contents', 'embedded.provisionprofile')
  if (fs.existsSync(embeddedProfile)) {
    fs.rmSync(embeddedProfile, { force: true })
  }
  setStringKey(infoPlist, 'CFBundleName', APP_NAME)
  setStringKey(infoPlist, 'CFBundleDisplayName', APP_NAME)
  setStringKey(infoPlist, 'CFBundleIdentifier', FALLBACK_BUNDLE_ID)
  copyIcons(appBundle, sourceIcon)
  if (prevSig.valid && !prevSig.adhoc) {
    capture('/usr/bin/codesign', ['--force', '--deep', '--sign', '-', appBundle])
  }
  console.warn(
    `[patch-dev-app] dev signing skipped (${reason}); using unsigned ${APP_NAME} (${FALLBACK_BUNDLE_ID}). iCloud Passwords requires Developer ID signing and provisioning profile.`
  )
}

function resolveSigningInputs() {
  const env = process.env
  if (env.POLA_DEV_SIGN === '0') {
    return { ready: false, reason: 'POLA_DEV_SIGN=0', profilePath: null, identityHash: null, keychainLocked: false }
  }
  if (!IDENTITY) {
    return { ready: false, reason: 'POLA_SIGN_IDENTITY not set', profilePath: null, identityHash: null, keychainLocked: false }
  }
  if (!TEAM_ID) {
    return { ready: false, reason: 'POLA_TEAM_ID not set', profilePath: null, identityHash: null, keychainLocked: false }
  }
  if (!RELEASE_ENTITLEMENTS || !fs.existsSync(RELEASE_ENTITLEMENTS) || !fs.existsSync(HELPER_ENTITLEMENTS)) {
    return { ready: false, reason: 'entitlements plist missing (set POLA_RELEASE_ENTITLEMENTS)', profilePath: null, identityHash: null, keychainLocked: false }
  }
  const rawProfile = expandHome(env.POLA_PROVISIONING_PROFILE)
  if (!rawProfile) {
    return { ready: false, reason: 'POLA_PROVISIONING_PROFILE not set', profilePath: null, identityHash: null, keychainLocked: false }
  }
  const profilePath = path.resolve(rawProfile)
  if (!fs.existsSync(profilePath)) {
    return { ready: false, reason: `provisioning profile not found at ${profilePath}`, profilePath: null, identityHash: null, keychainLocked: false }
  }
  const decoded = capture('/usr/bin/security', ['cms', '-D', '-i', profilePath])
  if (decoded.error || decoded.status !== 0) {
    return { ready: false, reason: 'provisioning profile could not be decoded', profilePath: null, identityHash: null, keychainLocked: false }
  }
  const validation = validateProvisioningProfileXml(decoded.stdout || decoded.output, EXPECTED_APP_ID)
  if (!validation.ok) {
    return { ready: false, reason: validation.reason, profilePath: null, identityHash: null, keychainLocked: false }
  }
  const identities = capture('/usr/bin/security', ['find-identity', '-v', '-p', 'codesigning'])
  const identityHash = identities.error || identities.status !== 0 ? null : extractIdentityHash(identities.output, IDENTITY)
  if (!identityHash) {
    return { ready: false, reason: `${IDENTITY} not found in keychain`, profilePath, identityHash: null, keychainLocked: false }
  }
  const keychain = capture('/usr/bin/security', ['show-keychain-info'])
  if (!isKeychainUnlockedOutput(keychain.status, keychain.output)) {
    return { ready: false, reason: 'login keychain is locked', profilePath, identityHash, keychainLocked: true }
  }
  return { ready: true, reason: null, profilePath, identityHash, keychainLocked: false }
}

export function main() {
  if (process.platform !== 'darwin') {
    return
  }

  const electronDir = path.join(ROOT, 'node_modules', 'electron')
  const appBundle = path.join(electronDir, 'dist', 'Electron.app')
  const infoPlist = path.join(appBundle, 'Contents', 'Info.plist')
  const sourceIcon = path.join(ROOT, 'resources', 'icon.icns')

  if (!fs.existsSync(infoPlist)) {
    return
  }

  const inputs = resolveSigningInputs()

  if (inputs.profilePath && isAlreadySignedDevApp(appBundle, infoPlist, sourceIcon, inputs.profilePath)) {
    if (inputs.ready && inputs.identityHash) {
      try {
        signNativeAddonIfNeeded(inputs.identityHash)
      } catch (error) {
        console.warn(`[patch-dev-app] could not sign native WebAuthn addon: ${error.message}`)
      }
    }
    return
  }

  if (!inputs.ready) {
    if (inputs.keychainLocked && isAlreadySignedDevApp(appBundle, infoPlist, sourceIcon, null)) {
      console.warn('[patch-dev-app] login keychain is locked; keeping existing signed Pola Dev bundle.')
      return
    }
    applyUnsignedFallback(appBundle, infoPlist, sourceIcon, inputs.reason)
    return
  }

  try {
    signDevBundle(appBundle, infoPlist, sourceIcon, inputs.profilePath, inputs.identityHash)
    console.log(`[patch-dev-app] signed ${APP_NAME} (${SIGNED_BUNDLE_ID}) with Developer ID and passkey entitlements.`)
  } catch (error) {
    applyUnsignedFallback(appBundle, infoPlist, sourceIcon, error.message)
  }
}

const isEntrypoint = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)
if (isEntrypoint) {
  main()
}
