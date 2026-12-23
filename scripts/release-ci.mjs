import fs from 'node:fs'
import path from 'node:path'

import { platformArtifactNames, run } from './release-build.mjs'
import { buildRecordName, removeBuildRecord } from './release-record.mjs'

const WORKFLOW = 'release.yml'

export const CI_PLATFORMS = ['win', 'linux']

export async function downloadCiBuilds({ github, commit, version, outputDir, pollMs }) {
  const workflowRun = await github.waitForWorkflowRun({
    workflow: WORKFLOW,
    commit,
    pollMs,
    onWait: (pending) => console.log(`waiting for GitHub to build Windows and Linux: ${pending.html_url}`)
  })
  fs.mkdirSync(outputDir, { recursive: true })
  for (const platform of CI_PLATFORMS) {
    const archive = path.join(outputDir, `build-${platform}.zip`)
    removeBuildRecord(outputDir, version, platform)
    await github.downloadRunArtifact(workflowRun, `build-${platform}`, archive)
    const expected = [...Object.values(platformArtifactNames(version)[platform]), buildRecordName(version, platform)]
    run('unzip', ['-o', '-q', archive, ...expected, '-d', outputDir])
    fs.rmSync(archive)
  }
}
