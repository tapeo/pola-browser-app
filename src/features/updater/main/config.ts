declare const __POLA_UPDATE_FEED_URL__: string | undefined
declare const __POLA_UPDATE_PUBLIC_KEY__: string | undefined
declare const __POLA_BUILD_VERSION__: string | undefined

export interface UpdaterConfig {
  feedUrl: string
  publicKey: string
  buildVersion: number
}

function bakedString(value: unknown): string {
  return typeof value === 'string' ? value.trim() : ''
}

function parseBuildVersion(raw: string): number {
  const value = Number.parseInt(raw, 10)
  return Number.isFinite(value) && value > 0 ? value : 0
}

export function resolveUpdaterConfig(
  env: Record<string, string | undefined>,
  allowEnvOverride: boolean
): UpdaterConfig {
  const bakedFeed = bakedString(typeof __POLA_UPDATE_FEED_URL__ === 'undefined' ? undefined : __POLA_UPDATE_FEED_URL__)
  const bakedKey = bakedString(typeof __POLA_UPDATE_PUBLIC_KEY__ === 'undefined' ? undefined : __POLA_UPDATE_PUBLIC_KEY__)
  const bakedBuild = bakedString(typeof __POLA_BUILD_VERSION__ === 'undefined' ? undefined : __POLA_BUILD_VERSION__)
  if (allowEnvOverride) {
    const envFeed = (env.POLA_UPDATE_FEED_URL ?? '').trim()
    const envKey = (env.POLA_UPDATE_PUBLIC_KEY ?? '').trim()
    const envBuild = (env.POLA_BUILD_VERSION ?? '').trim()
    return {
      feedUrl: envFeed || bakedFeed,
      publicKey: envKey || bakedKey,
      buildVersion: parseBuildVersion(envBuild || bakedBuild)
    }
  }
  return {
    feedUrl: bakedFeed,
    publicKey: bakedKey,
    buildVersion: parseBuildVersion(bakedBuild)
  }
}
