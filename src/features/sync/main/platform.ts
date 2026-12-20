import { resolvePlatform, type PolaPlatform } from '@/shared/common/platform'

export const syncPlatform: PolaPlatform = resolvePlatform(process.platform)
