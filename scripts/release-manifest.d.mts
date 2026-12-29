export interface ReleaseVersion {
  version: string
  buildVersion: number
}

export interface ReleaseAsset {
  name: string
  sha256: string
  size: number
}

export interface ManifestInput extends ReleaseVersion {
  releasedAt: string
  notes: string[]
  downloadUrl: string
  zip: ReleaseAsset
  dmg: ReleaseAsset
  windows: ReleaseAsset
  deb: ReleaseAsset
  rpm: ReleaseAsset
  appImage: ReleaseAsset
}

export interface ReleaseNotes {
  body: string
  items: string[]
  summary: string
  groups: { title: string; items: string[] }[]
  limits: string[]
}

export declare const UPDATE_PUBLIC_KEY: string
export declare function parseReleaseNotes(text: string): ReleaseNotes
export declare function compareVersions(left: string, right: string): number
export declare function assertNewerRelease(candidate: ReleaseVersion, published: ReleaseVersion): void
export declare function describeFile(filePath: string): { sha256: string; size: number }
export declare function derivePublicKey(privateKeyPath: string): string
export declare function openManifest(text: string, publicKeyBase64: string): ReleaseVersion
export declare function createManifestPayload(input: ManifestInput): Record<string, unknown>
export declare function parseLatestReleaseTag(feedXml: string): string | null
