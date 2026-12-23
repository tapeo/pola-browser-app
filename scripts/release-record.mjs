import fs from 'node:fs'
import path from 'node:path'

import { platformArtifactNames } from './release-build.mjs'
import { describeFile } from './release-manifest.mjs'

export function buildRecordName(version, platform) {
  return `Pola-${version}-build-${platform}.json`
}

function buildRecordPath(outputDir, version, platform) {
  return path.join(outputDir, buildRecordName(version, platform))
}

export function describeArtifacts(outputDir, version, platform) {
  const artifacts = {}
  for (const [kind, name] of Object.entries(platformArtifactNames(version)[platform])) {
    const filePath = path.join(outputDir, name)
    artifacts[kind] = { name, path: filePath, ...describeFile(filePath) }
  }
  return artifacts
}

export function removeBuildRecord(outputDir, version, platform) {
  fs.rmSync(buildRecordPath(outputDir, version, platform), { force: true })
}

export function writeBuildRecord({ outputDir, version, platform, commit, publicKey }) {
  const artifacts = describeArtifacts(outputDir, version, platform)
  const record = { commit, publicKey, sha256: {} }
  for (const [kind, artifact] of Object.entries(artifacts)) {
    record.sha256[kind] = artifact.sha256
  }
  fs.writeFileSync(buildRecordPath(outputDir, version, platform), `${JSON.stringify(record, null, 2)}\n`)
  return artifacts
}

export function readBuild({ outputDir, version, platform, commit, publicKey }) {
  const recordPath = buildRecordPath(outputDir, version, platform)
  if (!fs.existsSync(recordPath)) {
    throw new Error(`there is no finished ${platform} build of ${version}`)
  }
  const record = JSON.parse(fs.readFileSync(recordPath, 'utf8'))
  if (record.commit !== commit) {
    throw new Error(`the ${platform} build of ${version} does not come from the clean commit ${commit.slice(0, 7)}: build again`)
  }
  if (record.publicKey !== publicKey) {
    throw new Error(`the ${platform} build of ${version} carries another update key: build again`)
  }
  const artifacts = describeArtifacts(outputDir, version, platform)
  for (const [kind, artifact] of Object.entries(artifacts)) {
    if (artifact.sha256 !== record.sha256[kind]) {
      throw new Error(`${artifact.name} changed after the build: build again`)
    }
  }
  return artifacts
}
