export interface GitHubRelease {
  id: number
  html_url: string
  upload_url: string
}

export interface UploadableAsset {
  name: string
  path: string
  sha256: string
  size: number
}

export interface GitHubClient {
  assertCanPublish(tag: string, commit: string): Promise<void>
  prepareDraft(fields: { tag: string; name: string; body: string; commit: string; prerelease?: boolean }): Promise<GitHubRelease>
  uploadAsset(release: GitHubRelease, asset: UploadableAsset): Promise<void>
  publishDraft(release: GitHubRelease, options?: { prerelease?: boolean }): Promise<GitHubRelease>
}

export declare function createGitHubClient(options: {
  repository: string
  token?: string
  apiUrl?: string
}): GitHubClient
