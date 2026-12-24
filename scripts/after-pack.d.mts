import type { VmpOptions } from './vmp.mjs'

export interface AfterPackContext {
  electronPlatformName: string
  appOutDir: string
  packager: {
    appInfo: { productFilename: string }
    platformSpecificBuildOptions?: { provisioningProfile?: string }
    addElectronFuses?: (context: AfterPackContext, fuses: Record<string, unknown>) => Promise<void>
  }
}

export declare const ELECTRON_FUSES: Record<string, unknown>
export declare function applyElectronFuses(context: AfterPackContext): Promise<void>
export default function afterPack(context: AfterPackContext, options?: VmpOptions): Promise<void>
