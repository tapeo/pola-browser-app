export interface ReleaseCommand {
  command: 'release' | 'verify' | 'build' | 'publish' | 'help'
  version?: string
  platform?: 'mac' | 'win' | 'linux'
  options: {
    draft?: boolean
    help?: boolean
  }
}

export declare const PLATFORMS: ('mac' | 'win' | 'linux')[]
export declare const USAGE: string
export declare function parseCommand(argv: string[]): ReleaseCommand
export declare function requiredVariables(request: ReleaseCommand): string[]
export declare function loadConfiguration(required: string[]): string | undefined
export declare function resolvePublicKey(env?: Record<string, string | undefined>): string
