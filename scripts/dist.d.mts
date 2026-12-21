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
  hasMacIdentity?: (identity: string) => boolean
}): DistPlan

export declare function main(): void
