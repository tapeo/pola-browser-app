export interface ReleaseCommand {
  command: 'all' | 'verify' | 'build' | 'publish' | 'help'
  platform?: 'mac' | 'win' | 'linux'
  options: {
    'build-only'?: boolean
    draft?: boolean
    local?: boolean
    prerelease?: boolean
    'reuse-build'?: boolean
    'skip-checks'?: boolean
    help?: boolean
  }
}

export declare const PLATFORMS: ('mac' | 'win' | 'linux')[]
export declare const USAGE: string
export declare function parseCommand(argv: string[]): ReleaseCommand
export declare function requiredVariables(command: ReleaseCommand): string[]
export declare function loadConfiguration(required: string[]): string | undefined
export declare function resolvePublicKey(env?: Record<string, string | undefined>): string
