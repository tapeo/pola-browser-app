import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { APPIMAGE_RELEASE_NAME, APPIMAGE_ZSYNC_NAME } from './appimage-update.mjs'
import { run } from './release-build.mjs'
import {
  assertNewerRelease,
  createManifestPayload,
  describeFile,
  openManifest,
  parseLatestReleaseTag
} from './release-manifest.mjs'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
export const REPOSITORY = 'tapeo/pola-browser-app'
const RELEASES_URL = `https://github.com/${REPOSITORY}/releases`
const RELEASES_FEED_URL = `${RELEASES_URL}.atom`
const LATEST_MANIFEST_URL = `${RELEASES_URL}/latest/download/latest.json`
const SITE_FEED_URL = 'https://polabrowser.com/updates/v1/mac-arm64/latest.json'
const STABLE_DMG_NAME = 'Pola-arm64.dmg'
const FEED_ATTEMPTS = 12
const FEED_RETRY_MS = 5000

function publishedAppImage(artifacts) {
  return { ...artifacts.appImage, name: APPIMAGE_RELEASE_NAME }
}

function publishedAppImageZsync(artifacts) {
  return { ...artifacts.appImageZsync, name: APPIMAGE_ZSYNC_NAME }
}

export async function assertNewerThanPublished(release, publicKey) {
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
  assertNewerRelease(release, openManifest(await manifest.text(), publicKey))
}

export function signManifest({ release, notes, artifacts, publicKey, outputDir }) {
  const payload = createManifestPayload({
    ...release,
    zip: artifacts.zip,
    dmg: artifacts.dmg,
    windows: artifacts.windows,
    deb: artifacts.deb,
    rpm: artifacts.rpm,
    appImage: publishedAppImage(artifacts),
    notes: notes.items,
    releasedAt: new Date().toISOString(),
    downloadUrl: `${RELEASES_URL}/download/${release.tag}`
  })
  const payloadPath = path.join(outputDir, `Pola-${release.version}-manifest.json`)
  const manifestPath = path.join(outputDir, 'latest.json')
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

export async function uploadRelease({ github, release, notes, commit, artifacts, manifest, changelog, prerelease }) {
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
    publishedAppImage(artifacts),
    publishedAppImageZsync(artifacts),
    changelog,
    manifest
  ]
  for (const asset of assets) {
    console.log(asset.name)
    await github.uploadAsset(draft, asset)
  }
  return draft
}

export async function waitForFeed(url, expected) {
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

export async function publishRelease({ github, draft, release, manifest, prerelease }) {
  const published = await github.publishDraft(draft, { prerelease })
  let expected
  if (manifest) {
    expected = fs.readFileSync(manifest.path, 'utf8')
  } else {
    const response = await fetch(`${RELEASES_URL}/download/${release.tag}/latest.json`)
    if (!response.ok) {
      throw new Error(`the pre-release is published, but its latest.json is not available yet`)
    }
    expected = await response.text()
  }
  if (prerelease) {
    const asset = await fetch(`${RELEASES_URL}/download/${release.tag}/latest.json`)
    if (!asset.ok || (await asset.text()) !== expected) {
      throw new Error(`the pre-release is published, but its latest.json is not available yet`)
    }
    return published
  }
  await waitForFeed(LATEST_MANIFEST_URL, expected)
  await waitForFeed(SITE_FEED_URL, expected)
  return published
}
