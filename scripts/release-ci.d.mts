import type { GitHubClient } from './release-github.mjs'

export declare const CI_PLATFORMS: ('win' | 'linux')[]
export declare function downloadCiBuilds(options: {
  github: GitHubClient
  commit: string
  version: string
  outputDir: string
  pollMs?: number
}): Promise<void>
