import { z } from 'zod'
import { platformCopy } from '@/shared/common/platform'
import type { FeatureContext } from '@/shared/main/feature'
import { licensePlatform } from './platform'
import {
  activate,
  buildLicenseView,
  clearLicenseTestState,
  deactivate,
  debugSetTrialDaysAgo,
  openPurchase,
  setLicenseTransport,
  setupEngine,
  startEngine,
  stopEngine,
  verifyLicense
} from './engine'

export { buildLicenseView, setLicenseTransport, clearLicenseTestState }

export function registerLicense(ctx: FeatureContext): void {
  setupEngine(ctx)
  ctx.view.register(() => ({ license: buildLicenseView() }))
  ctx.commands.register({
    id: 'license.activate',
    title: 'Activate license',
    category: 'License',
    scope: 'any',
    schema: z.object({ key: z.string() }),
    run: (args) => activate(args.key)
  })
  ctx.commands.register({
    id: 'license.verify',
    title: 'Verify license now',
    category: 'License',
    scope: 'any',
    schema: z.undefined(),
    run: () => verifyLicense()
  })
  ctx.commands.register({
    id: 'license.deactivate',
    title: `Deactivate ${platformCopy(licensePlatform).deviceNoun}`,
    category: 'License',
    scope: 'any',
    schema: z.undefined(),
    run: () => deactivate()
  })
  ctx.commands.register({
    id: 'license.openPurchase',
    title: 'Buy a license',
    category: 'License',
    scope: 'any',
    schema: z.undefined(),
    run: () => openPurchase()
  })
  ctx.commands.register({
    id: 'license.debug.setTrialDaysAgo',
    title: 'Debug: set trial start days ago',
    category: 'Debug',
    scope: 'any',
    schema: z.object({ daysAgo: z.number().min(0).max(3650) }),
    run: (args) => debugSetTrialDaysAgo(args.daysAgo)
  })
  ctx.commands.register({
    id: 'license.debug.resetTrial',
    title: 'Debug: reset trial',
    category: 'Debug',
    scope: 'any',
    schema: z.undefined(),
    run: () => debugSetTrialDaysAgo(0)
  })
}

export function startLicense(ctx: FeatureContext): void {
  startEngine(ctx)
}

export function stopLicense(): void {
  stopEngine()
}
