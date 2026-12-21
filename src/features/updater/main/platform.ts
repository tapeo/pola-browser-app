import { resolvePlatform, type PolaPlatform } from '@/shared/common/platform'

export const updaterPlatform: PolaPlatform = resolvePlatform(process.platform)
