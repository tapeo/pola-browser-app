export interface SecretsClient {
  setEnvironmentSecret(name: string, value: string): Promise<void>
  removeRequiredReviewers(): Promise<void>
  ensureMainBranchPolicy(): Promise<void>
  listEnvironmentSecrets(): Promise<string[]>
  getEnvironment(): Promise<Record<string, unknown>>
}

export declare function createSecretsClient(options: {
  repository: string
  token: string
  apiUrl?: string
}): SecretsClient
