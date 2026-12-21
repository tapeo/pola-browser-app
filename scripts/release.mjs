#!/usr/bin/env node
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseArgs } from 'node:util'

import { artifactNames, buildLinux, buildMac, buildWindows, capture, notaryArgs, run } from './release-build.mjs'
import { createGitHubClient } from './release-github.mjs'
import {
  assertNewerRelease,
  createManifestPayload,
  derivePublicKey,
  describeFile,
  openManifest,
  parseLatestReleaseTag,
  parseReleaseNotes
} from './release-manifest.mjs'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const OUTPUT_DIR = path.join(ROOT, 'release')
const CONFIG_DIR = path.join(os.homedir(), '.config', 'pola')
const REPOSITORY = 'tapeo/pola-browser-app'
const RELEASES_URL = `https://github.com/${REPOSITORY}/releases`
const RELEASES_FEED_URL = `${RELEASES_URL}.atom`
const LATEST_MANIFEST_URL = `${RELEASES_URL}/latest/download/latest.json`
const SITE_FEED_URL = 'https://polabrowser.com/updates/v1/mac-arm64/latest.json'
const STABLE_DMG_NAME = 'Pola-arm64.dmg'
const FEED_ATTEMPTS = 12
const FEED_RETRY_MS = 5000
const FILE_VARIABLES = [
  'POLA_PROVISIONING_PROFILE',
  'POLA_RELEASE_ENTITLEMENTS',
  'POLA_UPDATE_SIGNING_KEY',
  'APPLE_API_KEY'
]
const REQUIRED_VARIABLES = [
  ...FILE_VARIABLES,
  'POLA_SIGN_IDENTITY',
  'APPLE_API_KEY_ID',
  'APPLE_API_ISSUER',
  'POLA_GOOGLE_CLIENT_ID',
  'POLA_GOOGLE_CLIENT_SECRET'
]
const USAGE = `Usage: pnpm release [options]

Builds Pola for macOS, Windows and Linux on this Mac, signs and notarizes the
macOS build, uploads everything to a GitHub draft and publishes it. The
version comes from package.json, the notes from release-notes/<version>.md.

  --build-only    build into release/ without touching GitHub
  --draft         upload to GitHub but leave the release as a draft
  --prerelease    publish as a pre-release instead of the latest stable release
  --reuse-build   upload the artifacts already built from this commit
  --skip-checks   skip typecheck, lint and unit tests
  --help          show this message`

function step(message) {
  console.log(`\n== ${message}`)
}

function parseOptions() {
  const { values } = parseArgs({
    options: {
      'build-only': { type: 'boolean', default: false },
      draft: { type: 'boolean', default: false },
      prerelease: { type: 'boolean', default: false },
      'reuse-build': { type: 'boolean', default: false },
      'skip-checks': { type: 'boolean', default: false },
      help: { type: 'boolean', short: 'h', default: false }
    }
  })
  if (values['build-only'] && (values.draft || values['reuse-build'])) {
    throw new Error('--build-only cannot be combined with --draft or --reuse-build')
  }
  return values
}

function loadConfiguration(needsGitHub) {
  for (const name of ['release.env', 'google.env']) {
    const file = path.join(CONFIG_DIR, name)
    if (fs.existsSync(file)) {
      process.loadEnvFile(file)
    }
  }
  const required = [...REQUIRED_VARIABLES]
  if (needsGitHub) {
    required.push('GITHUB_TOKEN')
  }
  const missing = required.filter((name) => !process.env[name]?.trim())
  if (missing.length > 0) {
    throw new Error(`missing in ${path.join(CONFIG_DIR, 'release.env')}: ${missing.join(', ')}`)
  }
  const unreadable = FILE_VARIABLES.filter((name) => !fs.existsSync(process.env[name]))
  if (unreadable.length > 0) {
    throw new Error(`these variables point to a missing file: ${unreadable.join(', ')}`)
  }
  const token = process.env.GITHUB_TOKEN
  delete process.env.GITHUB_TOKEN
  delete process.env.GH_TOKEN
  return token
}

function readRelease() {
  const { version } = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'))
  if (!/^\d+\.\d+\.\d+$/.test(version)) {
    throw new Error(`package.json has an unsupported version: ${version}`)
  }
  const builderConfig = fs.readFileSync(path.join(ROOT, 'electron-builder.yml'), 'utf8')
  const buildVersion = Number(builderConfig.match(/^buildVersion: "?(\d+)"?$/m)?.[1])
  if (!buildVersion) {
    throw new Error('electron-builder.yml has no buildVersion')
  }
  return { version, buildVersion, tag: `v${version}` }
}

function readNotes(version) {
  const file = path.join('release-notes', `${version}.md`)
  if (!fs.existsSync(path.join(ROOT, file))) {
    throw new Error(`write the release notes in ${file} and commit them`)
  }
  return parseReleaseNotes(fs.readFileSync(path.join(ROOT, file), 'utf8'))
}

function readSource() {
  return {
    commit: capture('git', ['rev-parse', 'HEAD']),
    isClean: capture('git', ['status', '--porcelain']) === ''
  }
}

function assertCleanSource(source) {
  if (!source.isClean) {
    throw new Error('there are uncommitted changes: commit them before releasing')
  }
}

function assertCanSign() {
  const probe = path.join(os.tmpdir(), `pola-sign-probe-${process.pid}`)
  fs.copyFileSync('/usr/bin/true', probe)
  try {
    capture('codesign', ['--force', '--sign', process.env.POLA_SIGN_IDENTITY, probe])
  } catch (error) {
    throw new Error(
      `cannot sign with ${process.env.POLA_SIGN_IDENTITY}: run this in Terminal on the Mac with the login keychain unlocked (${error.message.trim()})`
    )
  } finally {
    fs.rmSync(probe, { force: true })
  }
}

async function assertNewerThanPublished(release) {
  const feed = await fetch(RELEASES_FEED_URL)
  if (!feed.ok) {
    throw new Error(`cannot read the releases feed: GitHub answered ${feed.status}`)
  }
  const latestTag = parseLatestReleaseTag(await feed.text())
  if (!latestTag) {
    return
  }
  const manifest = await fetch(`${RELEASES_URL}/download/${latestTag}/latest.json`)
  if (!manifest.ok) {
    throw new Error(`cannot read the manifest of ${latestTag}: GitHub answered ${manifest.status}`)
  }
  assertNewerRelease(release, openManifest(await manifest.text(), process.env.POLA_UPDATE_SIGNING_KEY))
}

function buildRecordPath(version) {
  return path.join(OUTPUT_DIR, `Pola-${version}-build.json`)
}

function describeArtifacts(version) {
  const artifacts = {}
  for (const [kind, name] of Object.entries(artifactNames(version))) {
    const filePath = path.join(OUTPUT_DIR, name)
    artifacts[kind] = { name, path: filePath, ...describeFile(filePath) }
  }
  return artifacts
}

function readPreviousBuild({ version }, source) {
  const recordPath = buildRecordPath(version)
  if (!fs.existsSync(recordPath)) {
    throw new Error(`there is no finished build of ${version} to reuse`)
  }
  const record = JSON.parse(fs.readFileSync(recordPath, 'utf8'))
  if (record.commit !== source.commit) {
    throw new Error(`the build of ${version} does not come from the clean commit ${source.commit.slice(0, 7)}: build again`)
  }
  const artifacts = describeArtifacts(version)
  for (const [kind, artifact] of Object.entries(artifacts)) {
    if (artifact.sha256 !== record.sha256[kind]) {
      throw new Error(`${artifact.name} changed after the build: build again`)
    }
  }
  return artifacts
}

async function build(release, source, publicKey) {
  fs.rmSync(buildRecordPath(release.version), { force: true })
  const options = { ...release, publicKey, outputDir: OUTPUT_DIR }

  step('building Windows')
  const signingMode = await buildWindows(options)
  if (signingMode === 'unsigned') {
    console.warn('release: the Windows installer is not signed, SmartScreen will warn users')
  }

  step('building macOS')
  buildMac(options)

  step('building Linux')
  await buildLinux(options)

  const current = readSource()
  if (current.commit !== source.commit || current.isClean !== source.isClean) {
    throw new Error('the source changed during the build: build again')
  }
  const artifacts = describeArtifacts(release.version)
  const record = { commit: null, sha256: {} }
  if (source.isClean) {
    record.commit = source.commit
  }
  for (const [kind, artifact] of Object.entries(artifacts)) {
    record.sha256[kind] = artifact.sha256
  }
  fs.writeFileSync(buildRecordPath(release.version), `${JSON.stringify(record, null, 2)}\n`)
  return artifacts
}

function signManifest(release, notes, artifacts, publicKey) {
  const payload = createManifestPayload({
    ...release,
    zip: artifacts.zip,
    dmg: artifacts.dmg,
    windows: artifacts.windows,
    deb: artifacts.deb,
    rpm: artifacts.rpm,
    notes: notes.items,
    releasedAt: new Date().toISOString(),
    downloadUrl: `${RELEASES_URL}/download/${release.tag}`
  })
  const payloadPath = path.join(OUTPUT_DIR, `Pola-${release.version}-manifest.json`)
  const manifestPath = path.join(OUTPUT_DIR, 'latest.json')
  const script = path.join(ROOT, 'scripts', 'update-manifest.mjs')
  fs.writeFileSync(payloadPath, JSON.stringify(payload))
  run(process.execPath, [
    script,
    'sign',
    '--input',
    payloadPath,
    '--key',
    process.env.POLA_UPDATE_SIGNING_KEY,
    '--out',
    manifestPath
  ])
  run(process.execPath, [script, 'verify', '--input', manifestPath, '--public-key', publicKey])
  fs.rmSync(payloadPath)
  return { name: 'latest.json', path: manifestPath, ...describeFile(manifestPath) }
}

async function waitForFeed(url, expected) {
  for (let attempt = 1; attempt <= FEED_ATTEMPTS; attempt += 1) {
    const response = await fetch(url, { cache: 'no-store' })
    if (response.ok && (await response.text()) === expected) {
      console.log(`ok: ${url}`)
      return
    }
    await new Promise((resolve) => setTimeout(resolve, FEED_RETRY_MS))
  }
  throw new Error(`the release is published, but ${url} still serves another manifest`)
}

async function uploadRelease({ github, release, notes, commit, artifacts, manifest, prerelease }) {
  const draft = await github.prepareDraft({
    tag: release.tag,
    name: `Pola ${release.version}`,
    body: notes.body,
    commit,
    prerelease
  })
  const assets = [
    artifacts.zip,
    artifacts.dmg,
    { ...artifacts.dmg, name: STABLE_DMG_NAME },
    artifacts.windows,
    artifacts.deb,
    artifacts.rpm,
    manifest
  ]
  for (const asset of assets) {
    console.log(asset.name)
    await github.uploadAsset(draft, asset)
  }
  return draft
}

async function main() {
  const options = parseOptions()
  if (options.help) {
    console.log(USAGE)
    return
  }
  if (process.platform !== 'darwin') {
    throw new Error('releases are built on the Mac')
  }
  const needsGitHub = !options['build-only']
  const release = readRelease()
  step(`Pola ${release.version} (build ${release.buildVersion})`)

  const token = loadConfiguration(needsGitHub)
  const notes = readNotes(release.version)
  const source = readSource()
  const github = createGitHubClient({ repository: REPOSITORY, token })
  if (needsGitHub) {
    assertCleanSource(source)
    await github.assertCanPublish(release.tag, source.commit)
  }
  await assertNewerThanPublished(release)
  const publicKey = derivePublicKey(process.env.POLA_UPDATE_SIGNING_KEY)

  let artifacts
  if (options['reuse-build']) {
    artifacts = readPreviousBuild(release, source)
  } else {
    assertCanSign()
    capture('xcrun', ['notarytool', 'history', ...notaryArgs()])
    if (!options['skip-checks']) {
      step('typecheck, lint and unit tests')
      run('pnpm', ['typecheck'])
      run('pnpm', ['lint'])
      run('pnpm', ['test'])
    }
    artifacts = await build(release, source, publicKey)
  }
  const manifest = signManifest(release, notes, artifacts, publicKey)

  if (!needsGitHub) {
    step(`built in ${OUTPUT_DIR}, nothing uploaded`)
    return
  }

  step('uploading to GitHub')
  const draft = await uploadRelease({
    github,
    release,
    notes,
    commit: source.commit,
    artifacts,
    manifest,
    prerelease: options.prerelease
  })
  if (options.draft) {
    step(`draft ready: ${draft.html_url}`)
    return
  }

  step('publishing')
  const published = await github.publishDraft(draft, { prerelease: options.prerelease })
  const expected = fs.readFileSync(manifest.path, 'utf8')
  if (options.prerelease) {
    const asset = await fetch(`${RELEASES_URL}/download/${release.tag}/latest.json`)
    if (!asset.ok || (await asset.text()) !== expected) {
      throw new Error(`the pre-release is published, but its latest.json is not available yet`)
    }
    step(`Pola ${release.version} is live as a pre-release: ${published.html_url}`)
    return
  }
  await waitForFeed(LATEST_MANIFEST_URL, expected)
  await waitForFeed(SITE_FEED_URL, expected)
  step(`Pola ${release.version} is live: ${published.html_url}`)
}

try {
  await main()
} catch (error) {
  console.error(`release: ${error.message}`)
  process.exitCode = 1
}
