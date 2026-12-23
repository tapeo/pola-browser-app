import type { UploadableAsset } from './release-github.mjs'

export interface BuildLocation {
  outputDir: string
  version: string
  platform: 'mac' | 'win' | 'linux'
}

export interface BuildIdentity extends BuildLocation {
  publicKey: string
}

export declare function buildRecordName(version: string, platform: BuildLocation['platform']): string
export declare function describeArtifacts(outputDir: string, version: string, platform: BuildLocation['platform']): Record<string, UploadableAsset>
export declare function removeBuildRecord(outputDir: string, version: string, platform: BuildLocation['platform']): void
export declare function writeBuildRecord(build: BuildIdentity & { commit: string | null }): Record<string, UploadableAsset>
export declare function readBuild(build: BuildIdentity & { commit: string }): Record<string, UploadableAsset>
