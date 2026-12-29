import fs from 'node:fs'
import { createHash, createPrivateKey, createPublicKey, verify } from 'node:crypto'

const SITE_URL = 'https://polabrowser.com'
const MIN_MACOS = '13.0'
const MIN_WINDOWS = '10.0.19041'
const MIN_LINUX = '5.15'
const ED25519_SPKI_PREFIX = Buffer.from('302a300506032b6570032100', 'hex')
export const UPDATE_PUBLIC_KEY = 'MRv422RX+pp2T/AExUFAvgZgcr+nNq94XekWDiurJEc='

function isKnownLimits(title) {
  return title.trim().toLowerCase() === 'known limits'
}

function parseSections(lines) {
  const summaryLines = []
  const sections = []
  let section = null
  for (const line of lines) {
    const heading = /^##\s+(.+)$/.exec(line)
    if (heading) {
      section = { title: heading[1].trim(), items: [] }
      sections.push(section)
      continue
    }
    if (section) {
      if (line.startsWith('- ')) {
        section.items.push(line.slice(2).trim())
      }
      continue
    }
    if (!line.startsWith('- ')) {
      summaryLines.push(line)
    }
  }
  const groups = sections.filter((candidate) => !isKnownLimits(candidate.title))
  const limitsSection = sections.find((candidate) => isKnownLimits(candidate.title))
  return {
    summary: summaryLines.join('\n').trim(),
    groups,
    limits: limitsSection ? limitsSection.items : []
  }
}

export function parseReleaseNotes(text) {
  const body = text.trim()
  const lines = body.split(/\r?\n/)
  const bulletItems = lines
    .filter((line) => line.startsWith('- '))
    .map((line) => line.slice(2).trim())
    .filter(Boolean)
  const { summary, groups, limits } = parseSections(lines)
  const hasSections = groups.length > 0 || limits.length > 0
  const items = []
  if (hasSections) {
    for (const group of groups) {
      items.push(...group.items)
    }
  } else {
    items.push(...bulletItems)
  }
  if (items.length === 0) {
    throw new Error('the release notes need at least one line starting with "- "')
  }
  return { body, items, summary, groups, limits }
}

export function compareVersions(left, right) {
  const leftParts = left.split('.').map(Number)
  const rightParts = right.split('.').map(Number)
  for (let index = 0; index < 3; index += 1) {
    const difference = leftParts[index] - rightParts[index]
    if (difference !== 0) {
      return Math.sign(difference)
    }
  }
  return 0
}

export function assertNewerRelease(candidate, published) {
  if (compareVersions(candidate.version, published.version) <= 0) {
    throw new Error(`version ${candidate.version} is not newer than the published ${published.version}: bump package.json`)
  }
  if (candidate.buildVersion <= published.buildVersion) {
    throw new Error(
      `build ${candidate.buildVersion} is not newer than the published ${published.buildVersion}: bump buildVersion in electron-builder.yml`
    )
  }
}

export function describeFile(filePath) {
  const bytes = fs.readFileSync(filePath)
  return { sha256: createHash('sha256').update(bytes).digest('hex'), size: bytes.length }
}

function readKeyText(value) {
  if (value.includes('-----BEGIN')) {
    return value
  }
  return fs.readFileSync(value, 'utf8')
}

export function derivePublicKey(privateKeyPath) {
  const source = readKeyText(privateKeyPath)
  const privateKey = createPrivateKey(source)
  const publicKey = createPublicKey(privateKey)
  return publicKey.export({ format: 'der', type: 'spki' }).subarray(-32).toString('base64')
}

export function openManifest(text, publicKeyBase64) {
  const envelope = JSON.parse(text)
  const payload = Buffer.from(envelope.payload, 'base64')
  const der = Buffer.concat([ED25519_SPKI_PREFIX, Buffer.from(publicKeyBase64, 'base64')])
  const publicKey = createPublicKey({ key: der, format: 'der', type: 'spki' })
  if (!verify(null, payload, publicKey, Buffer.from(envelope.signature, 'base64'))) {
    throw new Error('the update key did not sign the published manifest: installed copies would reject this release')
  }
  return JSON.parse(payload.toString('utf8'))
}

export function createManifestPayload({ version, buildVersion, releasedAt, notes, downloadUrl, zip, dmg, windows, deb, rpm, appImage }) {
  const describeAsset = (asset) => ({
    url: `${downloadUrl}/${asset.name}`,
    sha256: asset.sha256,
    size: asset.size
  })
  return {
    schemaVersion: 1,
    channel: 'stable',
    version,
    buildVersion,
    releasedAt,
    minMacOS: MIN_MACOS,
    minWindows: MIN_WINDOWS,
    minLinux: MIN_LINUX,
    rolloutPercent: 100,
    downloadMode: 'direct',
    notes,
    notesUrl: `${SITE_URL}/changelog#${version}`,
    downloadPageUrl: `${SITE_URL}/download`,
    artifact: describeAsset(zip),
    dmg: describeAsset(dmg),
    windows: describeAsset(windows),
    linux: describeAsset(deb),
    linuxRpm: describeAsset(rpm),
    linuxAppImage: describeAsset(appImage)
  }
}

export function parseLatestReleaseTag(feedXml) {
  return /\/releases\/tag\/([^"<]+)/.exec(feedXml)?.[1] ?? null
}
