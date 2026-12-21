export interface VmpHookContext {
  electronPlatformName: string
  appOutDir: string
  packager: {
    appInfo: { productFilename: string }
    platformSpecificBuildOptions?: { provisioningProfile?: string }
    addElectronFuses?: (context: VmpHookContext, fuses: Record<string, unknown>) => Promise<void>
  }
}

export interface EvsRunOptions {
  env?: Record<string, string | undefined>
  hostPlatform?: string
  execImpl?: (command: string, args: string[], options: Record<string, unknown>) => void
  log?: (message: string) => void
}

export declare const ELECTRON_FUSES: Record<string, unknown>
export declare function applyElectronFuses(context: VmpHookContext): Promise<void>
export declare function runEvsSignPkg(appOutDir: string, options?: EvsRunOptions): boolean
export default function afterPack(context: VmpHookContext, options?: EvsRunOptions): Promise<void>
