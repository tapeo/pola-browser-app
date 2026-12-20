export declare const APP_NAME: string
export declare const DEFAULT_BUNDLE_ID: string
export declare const SIGNED_BUNDLE_ID: string
export declare const FALLBACK_BUNDLE_ID: string
export declare const IDENTITY: string
export declare const TEAM_ID: string
export declare const EXPECTED_APP_ID: string

export declare function parseEnvText(text: string): Record<string, string>
export declare function expandHome(value: string, homeDir?: string): string
export declare function extractIdentityHash(findIdentityOutput: string, identityName?: string): string | null
export declare function validateProvisioningProfileXml(
  plistXml: string,
  expectedAppId?: string
): { ok: boolean; reason: string | null }
export declare function hasSignedEntitlements(entitlementsXml: string, expectedAppId?: string): boolean
export declare function isKeychainUnlockedOutput(status: number | null, combinedOutput: string): boolean
export declare function main(): void
