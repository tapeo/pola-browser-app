#!/usr/bin/env node
import fs from 'node:fs'
import path from 'node:path'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

import { buildLinux, buildMac, buildWindows, capture, notaryArgs, run } from './release-build.mjs'
import { writeChangelogFile } from './release-changelog.mjs'
import { PLATFORMS, USAGE, loadConfiguration, parseCommand, requiredVariables, resolvePublicKey } from './release-config.mjs'
import { createGitHubClient } from './release-github.mjs'
import { UPDATE_PUBLIC_KEY, describeFile, openManifest, parseReleaseNotes } from './release-manifest.mjs'
import {
  REPOSITORY,
  assertNewerThanPublished,
  publishRelease,
  signManifest,
  uploadRelease,
  waitForFeed
} from './release-publish.mjs'
import { readBuild, removeBuildRecord, writeBuildRecord } from './release-record.mjs'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const OUTPUT_DIR = path.join(ROOT, 'release')
const WORKFLOW = 'release.yml'
const RELEASES_URL = `https://github.com/${REPOSITORY}/releases`
const LATEST_MANIFEST_URL = `${RELEASES_URL}/latest/download/latest.json`
const SITE_FEED_URL = 'https://polabrowser.com/updates/v1/mac-arm64/latest.json'
const RUN_POLL_MS = 30_000
const MAX_RUN_ATTEMPTS = 5
const RELEASE_FILES = ['package.json', 'electron-builder.yml']
const BUILDERS = {
  win: { label: 'Windows', build: buildWindows },
  mac: { label: 'macOS', build: buildMac },
  linux: { label: 'Linux', build: buildLinux }
}

function step(message) {
  console.log(`\n== ${message}`)
}

function readPackageVersion() {
  const { version } = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'))
  if (!/^\d+\.\d+\.\d+$/.test(version)) {
    throw new Error(`package.json has an unsupported version: ${version}`)
  }
  return version
}

function readBuildVersion() {
  const builderConfig = fs.readFileSync(path.join(ROOT, 'electron-builder.yml'), 'utf8')
  const buildVersion = Number(builderConfig.match(/^buildVersion: "?(\d+)"?$/m)?.[1])
  if (!buildVersion) {
    throw new Error('electron-builder.yml has no buildVersion')
  }
  return buildVersion
}

function readRelease(version = readPackageVersion()) {
  return { version, buildVersion: readBuildVersion(), tag: `v${version}` }
}

function notesPath(version) {
  return path.join(ROOT, 'release-notes', `${version}.md`)
}

function readNotes(version) {
  const file = notesPath(version)
  if (!fs.existsSync(file)) {
    throw new Error(`write the release notes in release-notes/${version}.md and commit them`)
  }
  return parseReleaseNotes(fs.readFileSync(file, 'utf8'))
}

function statusLines() {
  const result = spawnSync('git', ['status', '--porcelain'], { cwd: ROOT, encoding: 'utf8' })
  if (result.error) {
    throw new Error(`could not run git: ${result.error.message}`)
  }
  if (result.status !== 0) {
    throw new Error(`git status failed: ${result.stderr || result.stdout}`)
  }
  return result.stdout
    .split('\n')
    .filter(Boolean)
    .map((line) => line.slice(3).trim())
}

function readSource() {
  const lines = statusLines()
  return {
    commit: capture('git', ['rev-parse', 'HEAD']),
    branch: capture('git', ['rev-parse', '--abbrev-ref', 'HEAD']),
    isClean: lines.length === 0
  }
}

function dirtyFiles() {
  return statusLines()
}

function assertCleanSource(source) {
  if (!source.isClean) {
    throw new Error('there are uncommitted changes: commit them before releasing')
  }
}

function assertOnlyReleaseFiles(version) {
  const allowed = new Set([...RELEASE_FILES, `release-notes/${version}.md`])
  const extra = dirtyFiles().filter((file) => !allowed.has(file))
  if (extra.length > 0) {
    throw new Error(`there are uncommitted changes outside the release: ${extra.join(', ')}`)
  }
}

function publicKeyFor(env = process.env) {
  if (env.POLA_UPDATE_PUBLIC_KEY?.trim() || env.POLA_UPDATE_SIGNING_KEY?.trim()) {
    return resolvePublicKey(env)
  }
  return UPDATE_PUBLIC_KEY
}

function updatePackageVersion(version) {
  const file = path.join(ROOT, 'package.json')
  const source = fs.readFileSync(file, 'utf8')
  const updated = source.replace(/("version":\s*)"\d+\.\d+\.\d+"/, `$1"${version}"`)
  if (updated !== source) {
    fs.writeFileSync(file, updated)
  }
}

function updateBuildVersion(buildVersion) {
  const file = path.join(ROOT, 'electron-builder.yml')
  const source = fs.readFileSync(file, 'utf8')
  const updated = source.replace(/^buildVersion: "?\d+"?$/m, `buildVersion: "${buildVersion}"`)
  if (updated !== source) {
    fs.writeFileSync(file, updated)
  }
}

function prepareReleaseCommit(release) {
  const currentVersion = readPackageVersion()
  if (currentVersion !== release.version) {
    updatePackageVersion(release.version)
    updateBuildVersion(release.buildVersion + 1)
  }
  run('git', ['add', ...RELEASE_FILES, `release-notes/${release.version}.md`])
  const hasStaged = capture('git', ['diff', '--cached', '--name-only']) !== ''
  if (hasStaged) {
    run('git', ['commit', '-m', `chore(release): ${release.version}`])
  }
  return capture('git', ['rev-parse', 'HEAD'])
}

function pushReleaseCommit(source) {
  capture('git', ['fetch', 'origin'])
  const isMainAncestor = (() => {
    try {
      capture('git', ['merge-base', '--is-ancestor', 'origin/main', 'HEAD'])
      return true
    } catch {
      return false
    }
  })()
  if (!isMainAncestor) {
    throw new Error('main on GitHub has commits that this checkout does not have: bring development up to date first')
  }
  if (source.branch !== 'main') {
    run('git', ['push', 'origin', source.branch])
  }
  run('git', ['push', 'origin', 'HEAD:main'])
}

async function findRun(github, commit) {
  const runs = await github.listWorkflowRuns(WORKFLOW, { branch: 'main', event: 'workflow_dispatch' })
  return runs.find((candidate) => candidate.head_sha === commit) ?? null
}

async function waitForDispatchedRun(github, commit, startedAt) {
  for (;;) {
    const run = await findRun(github, commit)
    if (run && Date.parse(run.created_at) >= startedAt - 5000) {
      return run
    }
    await new Promise((resolve) => setTimeout(resolve, 5000))
  }
}

async function waitForRunAttempt(github, runId, previousAttempt) {
  for (;;) {
    const run = await github.getWorkflowRun(runId)
    if (run.run_attempt > previousAttempt && run.status !== 'completed') {
      return run
    }
    if (run.run_attempt > previousAttempt && run.status === 'completed') {
      return run
    }
    await new Promise((resolve) => setTimeout(resolve, 5000))
  }
}

async function runWorkflow(github, release, draft) {
  const source = readSource()
  assertCleanSource(source)
  const commit = source.commit
  const publicKey = publicKeyFor()
  await github.assertCanPublish(release.tag, commit, { allowsNewerMain: true })
  await assertNewerThanPublished(release, publicKey)

  let run = await findRun(github, commit)
  if (!run) {
    const startedAt = Date.now()
    const draftValue = String(Boolean(draft))
    await github.dispatchWorkflow(WORKFLOW, 'main', { version: release.version, draft: draftValue })
    run = await waitForDispatchedRun(github, commit, startedAt)
    step(`GitHub workflow started: ${run.html_url}`)
  }
  let rerunRequested = run.status === 'completed' && run.conclusion !== 'success'
  for (;;) {
    if (run.status !== 'completed') {
      step(`waiting for GitHub to build, sign and publish: ${run.html_url}`)
      run = await github.waitForRun({ runId: run.id, pollMs: RUN_POLL_MS })
    }
    if (run.conclusion === 'success') {
      return run
    }
    if (run.run_attempt >= MAX_RUN_ATTEMPTS) {
      throw new Error(`the workflow failed ${run.run_attempt} times: ${run.html_url}`)
    }
    const jobs = await github.listRunJobs(run.id)
    const didNotStart = jobs.some((job) => job.conclusion === 'cancelled' || !job.started_at || (job.steps?.length ?? 0) === 0)
    if (!rerunRequested && !didNotStart) {
      throw new Error(`the workflow ended with ${run.conclusion}: ${run.html_url}`)
    }
    rerunRequested = false
    step(`rerunning the failed jobs (attempt ${run.run_attempt + 1} of ${MAX_RUN_ATTEMPTS}): ${run.html_url}`)
    const previousAttempt = run.run_attempt
    await github.rerunFailedJobs(run.id)
    run = await waitForRunAttempt(github, run.id, previousAttempt)
  }
}

function expectedAssetNames(release) {
  return [
    `Pola-${release.version}-arm64-mac.zip`,
    `Pola-${release.version}-arm64.dmg`,
    'Pola-arm64.dmg',
    `Pola-${release.version}-x64-Setup.exe`,
    `Pola-${release.version}-x64.deb`,
    `Pola-${release.version}-x64.rpm`,
    'Pola-x64.AppImage',
    'Pola-x64.AppImage.zsync',
    'latest.json',
    'changelog.json'
  ]
}

async function verifyRelease({ github, release, published }) {
  const record = await github.getRelease(release.tag)
  if (!record) {
    throw new Error(`GitHub has no release ${release.tag}`)
  }
  if (published && record.draft) {
    throw new Error(`${release.tag} is still a draft: ${record.html_url}`)
  }
  if (!published && !record.draft) {
    throw new Error(`${release.tag} is already published: ${record.html_url}`)
  }
  const assetNames = new Set(record.assets.map((asset) => asset.name))
  const missing = expectedAssetNames(release).filter((name) => !assetNames.has(name))
  if (missing.length > 0) {
    throw new Error(`the release lacks: ${missing.join(', ')}`)
  }
  if (!published) {
    return record
  }
  const manifestResponse = await fetch(`${RELEASES_URL}/download/${release.tag}/latest.json`)
  if (!manifestResponse.ok) {
    throw new Error(`latest.json of ${release.tag} is not downloadable`)
  }
  const manifestText = await manifestResponse.text()
  const manifest = openManifest(manifestText, publicKeyFor())
  if (manifest.version !== release.version) {
    throw new Error(`latest.json says ${manifest.version}, expected ${release.version}`)
  }
  await waitForFeed(LATEST_MANIFEST_URL, manifestText)
  await waitForFeed(SITE_FEED_URL, manifestText)
  const changelogResponse = await fetch(`${RELEASES_URL}/download/${release.tag}/changelog.json`)
  if (!changelogResponse.ok) {
    throw new Error(`changelog.json of ${release.tag} is not downloadable`)
  }
  const changelog = await changelogResponse.json()
  if (!Array.isArray(changelog) || !changelog.some((entry) => entry.version === release.version)) {
    throw new Error(`changelog.json does not list ${release.version}`)
  }
  return record
}

async function releaseCommand({ release, token, options }) {
  const currentVersion = readPackageVersion()
  let nextBuildVersion = release.buildVersion
  if (currentVersion !== release.version) {
    nextBuildVersion = release.buildVersion + 1
  }
  step(`Pola ${release.version} (build ${nextBuildVersion})`)
  readNotes(release.version)
  const publicKey = publicKeyFor()
  const github = createGitHubClient({ repository: REPOSITORY, token })
  await assertNewerThanPublished({ ...release, buildVersion: nextBuildVersion }, publicKey)
  assertOnlyReleaseFiles(release.version)
  const source = readSource()
  step('commit and push the release')
  prepareReleaseCommit(release)
  pushReleaseCommit(source)
  const pushed = readSource()
  const updatedRelease = { ...release, buildVersion: readBuildVersion() }
  step('start or resume the GitHub workflow')
  await runWorkflow(github, updatedRelease, Boolean(options.draft))
  const record = await github.getRelease(updatedRelease.tag)
  if (record?.draft) {
    if (options.draft) {
      await verifyRelease({ github, release: updatedRelease, published: false })
      step(`draft ready: ${record.html_url}`)
      return
    }
    step('publishing the draft')
    await publishRelease({ github, draft: record, release: updatedRelease, prerelease: false })
  }
  const published = await verifyRelease({ github, release: updatedRelease, published: true })
  step(`Pola ${updatedRelease.version} is live: ${published.html_url}`)
}

async function verifyCommand({ release, token }) {
  const versionOverride = process.env.POLA_RELEASE_VERSION?.trim()
  if (versionOverride && versionOverride !== release.version) {
    throw new Error(`the workflow asked for ${versionOverride}, but package.json has ${release.version}`)
  }
  readNotes(release.version)
  const source = readSource()
  assertCleanSource(source)
  const github = createGitHubClient({ repository: REPOSITORY, token })
  await github.assertCanPublish(release.tag, source.commit, { allowsNewerMain: true, requiresWrite: false })
  await assertNewerThanPublished(release, publicKeyFor())
  step(`Pola ${release.version} is ready to build`)
}

async function buildCommand({ release }, platform) {
  const { label, build } = BUILDERS[platform]
  const source = readSource()
  assertCleanSource(source)
  if (platform === 'mac' && process.platform !== 'darwin') {
    throw new Error('the macOS build runs on a Mac')
  }
  if (platform === 'mac') {
    capture('xcrun', ['notarytool', 'history', ...notaryArgs()])
  }
  const publicKey = publicKeyFor()
  removeBuildRecord(OUTPUT_DIR, release.version, platform)
  step(`building ${label}`)
  const signingMode = await build({ ...release, publicKey, outputDir: OUTPUT_DIR })
  if (platform === 'win' && signingMode === 'unsigned') {
    console.warn('release: the Windows installer is not signed, SmartScreen will warn users')
  }
  assertCleanSource(readSource())
  writeBuildRecord({ outputDir: OUTPUT_DIR, version: release.version, platform, commit: source.commit, publicKey })
  step(`${label} build ready in ${OUTPUT_DIR}`)
}

function notesDate(version) {
  const value = capture('git', ['log', '-1', '--format=%cI', '--', `release-notes/${version}.md`])
  if (value) {
    return value
  }
  return new Date().toISOString()
}

function readFinishedBuilds({ release, publicKey }) {
  const source = readSource()
  const artifacts = {}
  for (const platform of PLATFORMS) {
    const build = { outputDir: OUTPUT_DIR, version: release.version, platform, commit: source.commit, publicKey }
    Object.assign(artifacts, readBuild(build))
  }
  return artifacts
}

async function publishCommand({ release, token, options }) {
  const notes = readNotes(release.version)
  const publicKey = publicKeyFor()
  const source = readSource()
  assertCleanSource(source)
  const github = createGitHubClient({ repository: REPOSITORY, token })
  await github.assertCanPublish(release.tag, source.commit, { allowsNewerMain: true, requiresWrite: false })
  const artifacts = readFinishedBuilds({ release, publicKey })
  const manifest = signManifest({ release, notes, artifacts, publicKey, outputDir: OUTPUT_DIR })
  const changelogPath = path.join(OUTPUT_DIR, 'changelog.json')
  writeChangelogFile({ notesDir: path.join(ROOT, 'release-notes'), outputPath: changelogPath, getDate: notesDate })
  const changelog = { name: 'changelog.json', path: changelogPath, ...describeFile(changelogPath) }
  step('uploading to GitHub')
  const draft = await uploadRelease({
    github,
    release,
    notes,
    commit: source.commit,
    artifacts,
    manifest,
    changelog,
    prerelease: false
  })
  if (options.draft) {
    step(`draft ready: ${draft.html_url}`)
    return
  }
  step('publishing')
  const published = await publishRelease({ github, draft, release, manifest, prerelease: false })
  step(`Pola ${release.version} is live: ${published.html_url}`)
}

async function main() {
  const request = parseCommand(process.argv.slice(2))
  if (request.command === 'help') {
    console.log(USAGE)
    return
  }
  const release = readRelease(request.command === 'release' ? request.version : readPackageVersion())
  step(`Pola ${release.version} (build ${release.buildVersion})`)
  const context = { release, token: loadConfiguration(requiredVariables(request)), options: request.options }
  if (request.command === 'release') {
    await releaseCommand(context)
    return
  }
  if (request.command === 'verify') {
    await verifyCommand(context)
    return
  }
  if (request.command === 'build') {
    await buildCommand(context, request.platform)
    return
  }
  await publishCommand(context)
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    await main()
  } catch (error) {
    console.error(`release: ${error.message}`)
    process.exitCode = 1
  }
}
