export interface GitHubRelease {
  id: number
  draft?: boolean
  html_url: string
  upload_url: string
  tag_name?: string
  assets?: { id: number; name: string }[]
}

export interface WorkflowRun {
  id: number
  status: string
  conclusion: string | null
  html_url: string
  run_attempt?: number
  created_at?: string
  head_sha?: string
  head_branch?: string
  event?: string
}

export interface WorkflowJob {
  conclusion: string | null
  started_at?: string | null
  steps?: unknown[]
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
  waitForRun(options: {
    runId: number
    pollMs?: number
    timeoutMs?: number
    onWait?: (run: WorkflowRun) => void
  }): Promise<WorkflowRun>
  downloadRunArtifact(run: WorkflowRun, name: string, filePath: string): Promise<void>
  prepareDraft(fields: { tag: string; name: string; body: string; commit: string; prerelease?: boolean }): Promise<GitHubRelease>
  uploadAsset(release: GitHubRelease, asset: UploadableAsset): Promise<void>
  publishDraft(release: GitHubRelease, options?: { prerelease?: boolean }): Promise<GitHubRelease>
  getRelease(tag: string): Promise<GitHubRelease | null>
  dispatchWorkflow(workflow: string, ref: string, inputs: Record<string, string>): Promise<void>
  listWorkflowRuns(workflow: string, query?: Record<string, string>): Promise<WorkflowRun[]>
  getWorkflowRun(runId: number): Promise<WorkflowRun>
  rerunFailedJobs(runId: number): Promise<void>
  listRunJobs(runId: number): Promise<WorkflowJob[]>
}

export declare function createGitHubClient(options: {
  repository: string
  token?: string
  apiUrl?: string
}): GitHubClient
