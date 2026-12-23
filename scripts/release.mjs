#!/usr/bin/env node
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { buildLinux, buildMac, buildWindows, capture, notaryArgs, run } from './release-build.mjs'
import { CI_PLATFORMS, downloadCiBuilds } from './release-ci.mjs'
import { PLATFORMS, USAGE, loadConfiguration, parseCommand, requiredVariables, resolvePublicKey } from './release-config.mjs'
import { createGitHubClient } from './release-github.mjs'
import { parseReleaseNotes } from './release-manifest.mjs'
import {
  REPOSITORY,
  assertNewerThanPublished,
  publishRelease,
  signManifest,
  uploadRelease
} from './release-publish.mjs'
import { readBuild, removeBuildRecord, writeBuildRecord } from './release-record.mjs'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const OUTPUT_DIR = path.join(ROOT, 'release')
const BUILDERS = {
  win: { label: 'Windows', build: buildWindows },
  mac: { label: 'macOS', build: buildMac },
  linux: { label: 'Linux', build: buildLinux }
}

function step(message) {
  console.log(`\n== ${message}`)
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

function assertCanBuildMac() {
  if (process.platform !== 'darwin') {
    throw new Error('the macOS app is built, signed and notarized on a Mac')
  }
  assertCanSign()
  capture('xcrun', ['notarytool', 'history', ...notaryArgs()])
}

function assertSameSource(source, message) {
  const current = readSource()
  if (current.commit !== source.commit || current.isClean !== source.isClean) {
    throw new Error(message)
  }
}

async function buildPlatform(platform, { release, source, publicKey }) {
  const { label, build } = BUILDERS[platform]
  removeBuildRecord(OUTPUT_DIR, release.version, platform)
  step(`building ${label}`)
  const signingMode = await build({ ...release, publicKey, outputDir: OUTPUT_DIR })
  if (platform === 'win' && signingMode === 'unsigned') {
    console.warn('release: the Windows installer is not signed, SmartScreen will warn users')
  }

  assertSameSource(source, 'the source changed during the build: build again')
  let commit = null
  if (source.isClean) {
    commit = source.commit
  }
  return writeBuildRecord({ outputDir: OUTPUT_DIR, version: release.version, platform, commit, publicKey })
}

async function buildAllPlatforms(context, { skipChecks }) {
  assertCanBuildMac()
  if (!skipChecks) {
    step('typecheck, lint and unit tests')
    run('pnpm', ['typecheck'])
    run('pnpm', ['lint'])
    run('pnpm', ['test'])
  }
  for (const platform of PLATFORMS) {
    removeBuildRecord(OUTPUT_DIR, context.release.version, platform)
  }
  const artifacts = {}
  for (const platform of PLATFORMS) {
    Object.assign(artifacts, await buildPlatform(platform, context))
  }
  return artifacts
}

function readFinishedBuilds({ release, source, publicKey }, platforms) {
  const artifacts = {}
  for (const platform of platforms) {
    const build = { outputDir: OUTPUT_DIR, version: release.version, platform, commit: source.commit, publicKey }
    Object.assign(artifacts, readBuild(build))
  }
  return artifacts
}

async function buildWithGitHub(context, github) {
  const { release, source } = context
  assertCanBuildMac()
  await downloadCiBuilds({ github, commit: source.commit, version: release.version, outputDir: OUTPUT_DIR })
  assertSameSource(source, 'the source changed while waiting for GitHub: run the release again')
  const downloaded = readFinishedBuilds(context, CI_PLATFORMS)
  return { ...downloaded, ...(await buildPlatform('mac', context)) }
}

async function verify({ release, token }) {
  readNotes(release.version)
  const source = readSource()
  assertCleanSource(source)
  const github = createGitHubClient({ repository: REPOSITORY, token })
  await github.assertCanPublish(release.tag, source.commit, { allowsNewerMain: true, requiresWrite: false })
  await assertNewerThanPublished(release, resolvePublicKey())
  step(`Pola ${release.version} is ready to build`)
}

async function build({ release }, platform) {
  const source = readSource()
  if (!source.isClean) {
    console.warn('release: there are uncommitted changes, publish will refuse this build')
  }
  const publicKey = resolvePublicKey()
  if (platform === 'mac') {
    assertCanBuildMac()
  }
  await buildPlatform(platform, { release, source, publicKey })
  step(`${BUILDERS[platform].label} build ready in ${OUTPUT_DIR}`)
}

async function releaseBuilds({ release, token }, { command, options }) {
  const reusesBuilds = command === 'publish'
  const needsGitHub = !options['build-only']
  const buildsHere = Boolean(options.local || options['build-only'])
  const notes = readNotes(release.version)
  const source = readSource()
  const github = createGitHubClient({ repository: REPOSITORY, token })
  if (needsGitHub) {
    assertCleanSource(source)
    await github.assertCanPublish(release.tag, source.commit, { allowsNewerMain: reusesBuilds || !buildsHere })
  }
  const publicKey = resolvePublicKey()
  await assertNewerThanPublished(release, publicKey)

  const context = { release, source, publicKey }
  let artifacts
  if (reusesBuilds) {
    artifacts = readFinishedBuilds(context, PLATFORMS)
  } else if (buildsHere) {
    artifacts = await buildAllPlatforms(context, { skipChecks: options['skip-checks'] })
  } else {
    artifacts = await buildWithGitHub(context, github)
  }
  const manifest = signManifest({ release, notes, artifacts, publicKey, outputDir: OUTPUT_DIR })

  if (!needsGitHub) {
    step(`built in ${OUTPUT_DIR}, nothing uploaded`)
    return
  }

  step('uploading to GitHub')
  const { prerelease } = options
  const draft = await uploadRelease({ github, release, notes, commit: source.commit, artifacts, manifest, prerelease })
  if (options.draft) {
    step(`draft ready: ${draft.html_url}`)
    return
  }

  step('publishing')
  const published = await publishRelease({ github, draft, release, manifest, prerelease })
  if (prerelease) {
    step(`Pola ${release.version} is live as a pre-release: ${published.html_url}`)
    return
  }
  step(`Pola ${release.version} is live: ${published.html_url}`)
}

async function main() {
  const request = parseCommand(process.argv.slice(2))
  if (request.command === 'help') {
    console.log(USAGE)
    return
  }
  if (request.command === 'all' && process.platform !== 'darwin') {
    throw new Error('the release is built and signed on the Mac')
  }
  const release = readRelease()
  step(`Pola ${release.version} (build ${release.buildVersion})`)
  const context = { release, token: loadConfiguration(requiredVariables(request)) }

  if (request.command === 'verify') {
    await verify(context)
    return
  }
  if (request.command === 'build') {
    await build(context, request.platform)
    return
  }
  await releaseBuilds(context, request)
}

try {
  await main()
} catch (error) {
  console.error(`release: ${error.message}`)
  process.exitCode = 1
}
