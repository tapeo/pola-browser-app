export interface GitHubRelease {
  id: number
  html_url: string
  upload_url: string
}

export interface WorkflowRun {
  id: number
  status: string
  conclusion: string | null
  html_url: string
}

export interface UploadableAsset {
  name: string
  path: string
  sha256: string
  size: number
}

export interface GitHubClient {
  assertCanPublish(tag: string, commit: string, options?: { allowsNewerMain?: boolean; requiresWrite?: boolean }): Promise<void>
  waitForWorkflowRun(options: {
    workflow: string
    commit: string
    branch?: string
    pollMs?: number
    timeoutMs?: number
    onWait?: (run: WorkflowRun) => void
  }): Promise<WorkflowRun>
  downloadRunArtifact(run: WorkflowRun, name: string, filePath: string): Promise<void>
  prepareDraft(fields: { tag: string; name: string; body: string; commit: string; prerelease?: boolean }): Promise<GitHubRelease>
  uploadAsset(release: GitHubRelease, asset: UploadableAsset): Promise<void>
  publishDraft(release: GitHubRelease, options?: { prerelease?: boolean }): Promise<GitHubRelease>
}

export declare function createGitHubClient(options: {
  repository: string
  token?: string
  apiUrl?: string
}): GitHubClient
