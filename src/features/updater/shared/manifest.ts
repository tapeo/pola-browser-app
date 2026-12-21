import { z } from 'zod'
import type { PolaPlatform } from '@/shared/common/platform'

export const UPDATE_ENVELOPE_FORMAT = 'pola-update-envelope-v1'
export const ACTIVE_CHANNEL = 'stable'

const httpsUrl = z.string().url().refine((value) => value.startsWith('https://'), 'must be an HTTPS URL')
const dottedVersion = z.string().regex(/^\d+(?:\.\d+){0,3}$/, 'invalid OS version')

export const manifestArtifactSchema = z.object({
  url: httpsUrl,
  sha256: z
    .string()
    .regex(/^[0-9a-fA-F]{64}$/, 'sha256 must be 64 hex characters')
    .transform((value) => value.toLowerCase()),
  size: z.number().int().positive()
})

export const manifestDiskImageSchema = z.object({
  url: httpsUrl,
  sha256: z
    .string()
    .regex(/^[0-9a-fA-F]{64}$/, 'sha256 must be 64 hex characters')
    .transform((value) => value.toLowerCase()),
  size: z.number().int().positive()
})

export const manifestSchema = z
  .object({
    schemaVersion: z.literal(1),
    channel: z.literal(ACTIVE_CHANNEL),
    version: z.string().regex(/^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/, 'invalid version'),
    buildVersion: z.number().int().nonnegative(),
    releasedAt: z.string().min(1),
    minMacOS: dottedVersion.optional(),
    minWindows: dottedVersion.optional(),
    rolloutPercent: z.number().int().min(0).max(100),
    downloadMode: z.enum(['direct', 'gated']).optional().default('direct'),
    downloadEndpoint: httpsUrl.optional(),
    notes: z.array(z.string()).max(100).optional().default([]),
    notesUrl: httpsUrl.optional(),
    downloadPageUrl: httpsUrl.optional(),
    artifact: manifestArtifactSchema,
    dmg: manifestDiskImageSchema.optional()
  })
  .refine((value) => Boolean(value.minMacOS || value.minWindows), {
    message: 'manifest must specify minMacOS or minWindows'
  })

export type UpdateManifest = z.infer<typeof manifestSchema>
export type UpdateManifestArtifact = z.infer<typeof manifestArtifactSchema>

export const envelopeSchema = z.object({
  format: z.literal(UPDATE_ENVELOPE_FORMAT),
  payload: z.string().min(1),
  signature: z.string().min(1)
})

export type UpdateEnvelope = z.infer<typeof envelopeSchema>

function parseNumericParts(version: string): { core: number[]; prerelease: string[] } {
  const [corePart, prereleasePart = ''] = version.split('-', 2)
  const core = corePart.split('.').map((part) => {
    const value = Number.parseInt(part, 10)
    return Number.isFinite(value) ? value : 0
  })
  const prerelease = prereleasePart ? prereleasePart.split('.') : []
  return { core, prerelease }
}

export function compareSemver(left: string, right: string): -1 | 0 | 1 {
  const a = parseNumericParts(left)
  const b = parseNumericParts(right)
  const length = Math.max(a.core.length, b.core.length)
  for (let index = 0; index < length; index += 1) {
    const diff = (a.core[index] ?? 0) - (b.core[index] ?? 0)
    if (diff !== 0) {
      return diff > 0 ? 1 : -1
    }
  }
  if (a.prerelease.length === 0 && b.prerelease.length === 0) {
    return 0
  }
  if (a.prerelease.length === 0) {
    return 1
  }
  if (b.prerelease.length === 0) {
    return -1
  }
  const preLength = Math.max(a.prerelease.length, b.prerelease.length)
  for (let index = 0; index < preLength; index += 1) {
    const leftPart = a.prerelease[index]
    const rightPart = b.prerelease[index]
    if (leftPart === undefined) {
      return -1
    }
    if (rightPart === undefined) {
      return 1
    }
    const leftNumber = /^\d+$/.test(leftPart) ? Number.parseInt(leftPart, 10) : null
    const rightNumber = /^\d+$/.test(rightPart) ? Number.parseInt(rightPart, 10) : null
    if (leftNumber !== null && rightNumber !== null) {
      if (leftNumber !== rightNumber) {
        return leftNumber > rightNumber ? 1 : -1
      }
      continue
    }
    if (leftNumber !== null) {
      return -1
    }
    if (rightNumber !== null) {
      return 1
    }
    if (leftPart !== rightPart) {
      return leftPart > rightPart ? 1 : -1
    }
  }
  return 0
}

export function compareDottedVersions(left: string, right: string): -1 | 0 | 1 {
  const a = left.split('.').map((part) => Number.parseInt(part, 10) || 0)
  const b = right.split('.').map((part) => Number.parseInt(part, 10) || 0)
  const length = Math.max(a.length, b.length)
  for (let index = 0; index < length; index += 1) {
    const diff = (a[index] ?? 0) - (b[index] ?? 0)
    if (diff !== 0) {
      return diff > 0 ? 1 : -1
    }
  }
  return 0
}

export function isMinMacOSCompatible(minMacOS: string, systemVersion: string): boolean {
  return compareDottedVersions(systemVersion, minMacOS) >= 0
}

export function requiredMinOs(
  manifest: Pick<UpdateManifest, 'minMacOS' | 'minWindows'>,
  platform: PolaPlatform
): string | null {
  if (platform === 'win32') {
    return manifest.minWindows ?? null
  }
  return manifest.minMacOS ?? null
}

export function isMinOsCompatible(
  manifest: Pick<UpdateManifest, 'minMacOS' | 'minWindows'>,
  systemVersion: string,
  platform: PolaPlatform
): boolean {
  const required = requiredMinOs(manifest, platform)
  if (!required) {
    return true
  }
  return compareDottedVersions(systemVersion, required) >= 0
}

export function isNewerVersion(
  manifest: Pick<UpdateManifest, 'version' | 'buildVersion'>,
  currentVersion: string,
  currentBuildVersion: number
): boolean {
  const versionOrder = compareSemver(manifest.version, currentVersion)
  if (versionOrder > 0) {
    return true
  }
  if (versionOrder < 0) {
    return false
  }
  if (manifest.buildVersion <= 0 || currentBuildVersion <= 0) {
    return false
  }
  return manifest.buildVersion > currentBuildVersion
}

export function isInRollout(rolloutBucket: number, rolloutPercent: number): boolean {
  if (rolloutPercent >= 100) {
    return true
  }
  if (rolloutPercent <= 0) {
    return false
  }
  return rolloutBucket < rolloutPercent
}
