export interface VmpOptions {
  env?: Record<string, string | undefined>
  hostPlatform?: string
  execImpl?: (file: string, args: string[], options: { stdio: string; env: Record<string, string | undefined> }) => unknown
  log?: (message: string) => void
}

export declare function signVmp(appOutDir: string, options?: VmpOptions): boolean
export declare function verifyVmp(appOutDir: string, options?: VmpOptions): void
