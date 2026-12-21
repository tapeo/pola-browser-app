import { resolvePlatform, type PolaPlatform } from '@/shared/common/platform'

export const drmPreloadPlatform: PolaPlatform = resolvePlatform(process.platform)
