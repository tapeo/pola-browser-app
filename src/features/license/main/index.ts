import { z } from 'zod'
import type { FeatureContext } from '@/shared/main/feature'
import {
  activate,
  buildLicenseView,
  clearLicenseTestState,
  deactivate,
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
    title: 'Deactivate this Mac',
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
}

export function startLicense(ctx: FeatureContext): void {
  startEngine(ctx)
}

export function stopLicense(): void {
  stopEngine()
}
