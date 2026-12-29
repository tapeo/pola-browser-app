export declare function signManifest(options: {
  release: { version: string; buildVersion: number; tag: string }
  notes: { items: string[] }
  artifacts: Record<string, { name: string; sha256: string; size: number }>
  publicKey: string
  outputDir: string
}): { name: string; path: string; sha256: string; size: number }
