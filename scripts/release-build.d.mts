export declare const SYNC_AUTH_URL: string
export declare function platformArtifactNames(version: string): {
  mac: { zip: string; dmg: string }
  win: { windows: string }
  linux: { deb: string; rpm: string; appImage: string; appImageZsync: string }
}
export declare function artifactNames(version: string): Record<string, string>
export declare function assertReleaseBundle(asar: string, feed: string, publicKey: string): void
export declare function buildMac(options: { version: string; buildVersion: number; publicKey: string; outputDir: string }): Promise<void>
