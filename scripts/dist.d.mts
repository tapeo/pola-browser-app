export interface DistPlan {
  target: 'darwin' | 'win32' | 'linux'
  arch: string
  args: string[]
  signingMode: 'developer-id' | 'adhoc' | 'azure' | 'pfx' | 'unsigned'
  identity?: string
}

export declare function buildDistArgs(options?: {
  hostPlatform?: string
  env?: Record<string, string | undefined>
  argv?: string[]
  readIdentities?: () => string | null
}): DistPlan

export declare function readCodesigningIdentities(): string | null
export declare function listDeveloperIdNames(output: string): string[]
export declare function toBuilderIdentity(name: string): string

export declare function main(): void
