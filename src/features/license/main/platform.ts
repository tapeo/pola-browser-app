import { resolvePlatform, type PolaPlatform } from '@/shared/common/platform'

export const licensePlatform: PolaPlatform = resolvePlatform(process.platform)
