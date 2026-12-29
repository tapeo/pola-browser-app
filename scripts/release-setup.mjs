#!/usr/bin/env node
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { spawnSync } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { fileURLToPath } from 'node:url'
import { createInterface } from 'node:readline/promises'
import { stdin, stdout } from 'node:process'

import { UPDATE_PUBLIC_KEY, derivePublicKey } from './release-manifest.mjs'
import { createSecretsClient } from './release-secrets.mjs'

const CONFIG_DIR = path.join(os.homedir(), '.config', 'pola')
const SIGNING_DIR = path.join(CONFIG_DIR, 'pola-release')
const ENVIRONMENT = 'release'
const REPOSITORY = 'tapeo/pola-browser-app'
const DOWNLOADS_DIR = path.join(os.homedir(), 'Downloads')
const APPLE_PAGES = {
  certificates: 'https://developer.apple.com/account/resources/certificates/add',
  profiles: 'https://developer.apple.com/account/resources/profiles/list',
  apiKeys: 'https://appstoreconnect.apple.com/access/integrations/api'
}

function fail(message) {
  throw new Error(message)
}

function capture(command, args, options = {}) {
  const result = spawnSync(command, args, { encoding: 'utf8', ...options })
  if (result.error) {
    fail(`could not run ${command}: ${result.error.message}`)
  }
  if (result.status !== 0) {
    fail(`${command} failed: ${result.stderr || result.stdout}`)
  }
  return result.stdout
}

function captureBuffer(command, args) {
  const result = spawnSync(command, args, { encoding: null })
  if (result.error) {
    fail(`could not run ${command}: ${result.error.message}`)
  }
  if (result.status !== 0) {
    fail(`${command} failed: ${result.stderr.toString()}`)
  }
  return result.stdout
}

function openPage(url) {
  if (process.env.POLA_RELEASE_SETUP_NO_BROWSER === '1') {
    return
  }
  capture('open', [url])
}

function isPem(text, label) {
  return text.includes(`-----BEGIN ${label}-----`)
}

function parseCertificateSubject(subjectLine) {
  const cnMatch = /(?:^|,)CN=([^,]+)/.exec(subjectLine)
  const ouMatch = /(?:^|,)OU=([^,]+)/.exec(subjectLine)
  if (!cnMatch || !ouMatch) {
    fail(`cannot read the name and team from the certificate subject: ${subjectLine}`)
  }
  return { commonName: cnMatch[1].trim(), teamId: ouMatch[1].trim() }
}

export function identityFromSubject({ commonName, teamId }) {
  if (commonName.startsWith('Developer ID Application: ')) {
    return commonName
  }
  return `Developer ID Application: ${commonName} (${teamId})`
}

export function parseProvisioningProfile(xml) {
  const teamBlock = /<key>TeamIdentifier<\/key>\s*<array>([\s\S]*?)<\/array>/.exec(xml)
  const teamIds = []
  if (teamBlock) {
    for (const match of teamBlock[1].matchAll(/<string>([^<]+)<\/string>/g)) {
      teamIds.push(match[1].trim())
    }
  }
  const certificatesBlock = /<key>DeveloperCertificates<\/key>\s*<array>([\s\S]*?)<\/array>/.exec(xml)
  const certificates = []
  if (certificatesBlock) {
    for (const match of certificatesBlock[1].matchAll(/<data>([\s\S]*?)<\/data>/g)) {
      certificates.push(match[1].replace(/\s+/g, ''))
    }
  }
  return { teamIds, certificates }
}

function toPemCertificate(sourcePath, destinationPath) {
  const raw = fs.readFileSync(sourcePath)
  const text = raw.toString('utf8')
  if (isPem(text, 'CERTIFICATE')) {
    fs.writeFileSync(destinationPath, text)
    return
  }
  capture('openssl', ['x509', '-inform', 'DER', '-in', sourcePath, '-out', destinationPath])
}

function loadCertificate(certificatePath, keyPath) {
  const certPemPath = path.join(SIGNING_DIR, 'certificate.pem')
  toPemCertificate(certificatePath, certPemPath)
  const certificatePublicKey = capture('openssl', ['x509', '-in', certPemPath, '-pubkey', '-noout'])
  const privatePublicKey = capture('openssl', ['pkey', '-in', keyPath, '-pubout'])
  if (certificatePublicKey.trim() !== privatePublicKey.trim()) {
    fail('the certificate does not belong to the private key made by this script: download the certificate issued for its request')
  }
  const subjectLine = capture('openssl', ['x509', '-in', certPemPath, '-noout', '-subject', '-nameopt', 'RFC2253'])
  const subject = parseCertificateSubject(subjectLine)
  const der = captureBuffer('openssl', ['x509', '-in', certPemPath, '-outform', 'DER'])
  return {
    pemPath: certPemPath,
    derBase64: der.toString('base64'),
    subject,
    identity: identityFromSubject(subject)
  }
}

function createSigningRequest() {
  fs.mkdirSync(SIGNING_DIR, { recursive: true, mode: 0o700 })
  const keyPath = path.join(SIGNING_DIR, 'release-signing.key')
  const requestPath = path.join(SIGNING_DIR, 'release-signing.csr')
  if (!fs.existsSync(keyPath) || !fs.existsSync(requestPath)) {
    fs.rmSync(keyPath, { force: true })
    fs.rmSync(requestPath, { force: true })
    const email = process.env.POLA_RELEASE_EMAIL ?? 'info@matteoricupero.it'
    const commonName = process.env.POLA_RELEASE_NAME ?? 'Matteo Ricupero'
    capture('openssl', [
      'req',
      '-new',
      '-newkey',
      'rsa:2048',
      '-nodes',
      '-keyout',
      keyPath,
      '-out',
      requestPath,
      '-subj',
      `/emailAddress=${email}/CN=${commonName}/C=IT`
    ])
    fs.chmodSync(keyPath, 0o600)
  }
  return { keyPath, requestPath }
}

function exportPkcs12({ keyPath, certPemPath, outputPath, password }) {
  // macOS `security import` rejects the AES and SHA-256 defaults of OpenSSL 3 and later.
  capture('openssl', [
    'pkcs12',
    '-export',
    '-keypbe',
    'PBE-SHA1-3DES',
    '-certpbe',
    'PBE-SHA1-3DES',
    '-macalg',
    'sha1',
    '-out',
    outputPath,
    '-inkey',
    keyPath,
    '-in',
    certPemPath,
    '-passout',
    `pass:${password}`
  ])
}

function validateProvisioningProfile(profilePath, certificate) {
  const xml = capture('security', ['cms', '-D', '-i', profilePath])
  const profile = parseProvisioningProfile(xml)
  if (!profile.teamIds.includes(certificate.subject.teamId)) {
    fail(`the provisioning profile does not belong to team ${certificate.subject.teamId}`)
  }
  if (!profile.certificates.includes(certificate.derBase64)) {
    fail('the provisioning profile does not include the new certificate: create a new Pola profile with this certificate')
  }
}

function latestDownload(extension) {
  if (!fs.existsSync(DOWNLOADS_DIR)) {
    return null
  }
  const files = fs
    .readdirSync(DOWNLOADS_DIR)
    .filter((name) => name.toLowerCase().endsWith(extension))
    .map((name) => path.join(DOWNLOADS_DIR, name))
    .sort((left, right) => fs.statSync(right).mtimeMs - fs.statSync(left).mtimeMs)
  return files[0] ?? null
}

async function ask(rl, envName, promptText, fallback = '') {
  const preset = process.env[envName]
  const isNonInteractive = process.env.POLA_RELEASE_SETUP_NONINTERACTIVE === '1' || preset !== undefined
  if (isNonInteractive) {
    const value = preset ?? fallback
    console.log(`${promptText}${value}`)
    return value
  }
  return rl.question(promptText)
}

async function chooseFile(rl, envName, label, extension, exampleName) {
  const suggestion = latestDownload(extension)
  const hint = suggestion ? ` [${suggestion}]` : ''
  const answer = (await ask(rl, envName, `Path to the ${label}${hint}: `)).trim()
  const chosen = answer || suggestion
  if (!chosen) {
    fail(`missing ${exampleName}: download it from Apple first`)
  }
  const resolved = path.resolve(chosen.replace(/^~(?=\/)/, os.homedir()))
  if (!fs.existsSync(resolved)) {
    fail(`does not exist: ${resolved}`)
  }
  return resolved
}

function readEnvironmentConfig() {
  const providedToken = process.env.GITHUB_TOKEN?.trim()
  const file = path.join(CONFIG_DIR, 'release.env')
  if (fs.existsSync(file)) {
    process.loadEnvFile(file)
  }
  const token = providedToken || process.env.GITHUB_TOKEN?.trim()
  if (!token) {
    fail(`set GITHUB_TOKEN in ${file} or in the environment: it uploads the secrets and updates the environment`)
  }
  return token
}

function readSigningKey() {
  const value = process.env.POLA_UPDATE_SIGNING_KEY?.trim()
  if (!value) {
    fail('set POLA_UPDATE_SIGNING_KEY in ~/.config/pola/release.env')
  }
  let content
  if (isPem(value, 'PRIVATE KEY')) {
    content = value
  } else {
    content = fs.readFileSync(value, 'utf8').trim()
  }
  const temporaryKey = path.join(SIGNING_DIR, 'update-check.key')
  fs.writeFileSync(temporaryKey, `${content}\n`)
  const derived = derivePublicKey(temporaryKey)
  fs.rmSync(temporaryKey, { force: true })
  if (derived !== UPDATE_PUBLIC_KEY) {
    fail('POLA_UPDATE_SIGNING_KEY is not the key that signs Pola update manifests')
  }
  return content
}

function readEntitlements() {
  const file = process.env.POLA_RELEASE_ENTITLEMENTS?.trim() || path.join(CONFIG_DIR, 'entitlements.mac.release.plist')
  if (!fs.existsSync(file)) {
    fail(`missing entitlements file: ${file}`)
  }
  return fs.readFileSync(file)
}

function base64File(filePath) {
  return fs.readFileSync(filePath).toString('base64')
}

async function main() {
  const token = readEnvironmentConfig()
  fs.mkdirSync(SIGNING_DIR, { recursive: true, mode: 0o700 })
  const rl = createInterface({ input: stdin, output: stdout })
  try {
    const signing = createSigningRequest()
    console.log(`\n1. Request created: ${signing.requestPath}`)
    console.log('   Open the Apple certificates page, choose Developer ID Application, upload the request and download the certificate.')
    openPage(APPLE_PAGES.certificates)
    await ask(rl, 'POLA_SETUP_CERT_READY', '   Press Enter when the certificate is downloaded... ')
    const certificatePath = await chooseFile(rl, 'POLA_SETUP_CERTIFICATE_PATH', 'downloaded certificate', '.cer', 'the Developer ID Application certificate')
    const certificate = loadCertificate(certificatePath, signing.keyPath)
    console.log(`   Certificate: ${certificate.identity}`)

    console.log('\n2. Open the Apple profiles page, create or edit the Pola profile with this certificate and download it.')
    openPage(APPLE_PAGES.profiles)
    await ask(rl, 'POLA_SETUP_PROFILE_READY', '   Press Enter when the provisioning profile is downloaded... ')
    const profilePath = await chooseFile(rl, 'POLA_SETUP_PROFILE_PATH', 'provisioning profile', '.provisionprofile', 'the Pola provisioning profile')
    validateProvisioningProfile(profilePath, certificate)

    console.log('\n3. Open the App Store Connect API keys page and create a key named Pola release with Developer access.')
    openPage(APPLE_PAGES.apiKeys)
    const apiKeyPath = await chooseFile(rl, 'POLA_SETUP_APPLE_API_KEY_PATH', 'Apple API key (.p8)', '.p8', 'the App Store Connect API key')
    const apiKeyContent = fs.readFileSync(apiKeyPath, 'utf8').trim()
    if (!isPem(apiKeyContent, 'PRIVATE KEY')) {
      fail('the Apple API key is not a .p8 private key')
    }
    const fileNameMatch = /AuthKey_([A-Z0-9]+)\.p8$/i.exec(path.basename(apiKeyPath))
    const defaultKeyId = fileNameMatch ? fileNameMatch[1] : ''
    const keyIdAnswer = (await ask(rl, 'POLA_SETUP_APPLE_KEY_ID', `   Apple API Key ID${defaultKeyId ? ` [${defaultKeyId}]` : ''}: `, defaultKeyId)).trim()
    const apiKeyId = keyIdAnswer || defaultKeyId
    if (!apiKeyId) {
      fail('missing Apple API Key ID')
    }
    const issuerAnswer = (await ask(rl, 'POLA_SETUP_APPLE_ISSUER', '   Apple API Issuer ID: ', process.env.APPLE_API_ISSUER?.trim() ?? '')).trim()
    const apiIssuer = issuerAnswer || process.env.APPLE_API_ISSUER?.trim()
    if (!apiIssuer) {
      fail('missing Apple API Issuer ID')
    }

    const updateSigningKey = readSigningKey()
    const entitlements = readEntitlements()
    const p12Path = path.join(SIGNING_DIR, 'certificate.p12')
    const p12Password = randomBytes(24).toString('base64')
    exportPkcs12({
      keyPath: signing.keyPath,
      certPemPath: certificate.pemPath,
      outputPath: p12Path,
      password: p12Password
    })

    const secrets = {
      MAC_CERTIFICATE_P12: base64File(p12Path),
      MAC_CERTIFICATE_PASSWORD: p12Password,
      MAC_PROVISIONING_PROFILE: base64File(profilePath),
      MAC_ENTITLEMENTS: entitlements.toString('base64'),
      MAC_SIGN_IDENTITY: certificate.identity,
      APPLE_API_KEY: apiKeyContent,
      APPLE_API_KEY_ID: apiKeyId,
      APPLE_API_ISSUER: apiIssuer,
      POLA_UPDATE_SIGNING_KEY: updateSigningKey
    }
    for (const name of ['EVS_ACCOUNT_NAME', 'EVS_PASSWD']) {
      const value = process.env[name]?.trim()
      if (!value) {
        fail(`missing ${name} in ~/.config/pola/release.env`)
      }
      secrets[name] = value
    }

    console.log(`\n4. Uploading ${Object.keys(secrets).length} secrets to the ${ENVIRONMENT} environment`)
    const client = createSecretsClient({ repository: REPOSITORY, token })
    for (const [name, value] of Object.entries(secrets)) {
      await client.setEnvironmentSecret(name, value)
      console.log(`   ${name}`)
    }
    await client.removeRequiredReviewers()
    await client.ensureMainBranchPolicy()
    console.log('\nRelease secrets are ready. The environment release now runs on main without manual approval.')
  } finally {
    rl.close()
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    await main()
  } catch (error) {
    console.error(`release-setup: ${error.message}`)
    process.exitCode = 1
  }
}
