import { z } from 'zod'
import type { FeatureContext } from '@/shared/main/feature'
import {
  buildUpdaterView,
  checkForUpdates,
  clearUpdaterTestState,
  DEBUG_UPDATER_STATES,
  debugSetState,
  dismissNotice,
  openDownloadPage,
  openReleaseNotes,
  setUpdaterCapabilityOverride,
  setUpdaterSettings,
  setUpdaterTransport,
  setupEngine,
  skipVersion,
  startEngine,
  stopEngine
} from './engine'

export {
  buildUpdaterView,
  clearUpdaterTestState,
  setUpdaterCapabilityOverride,
  setUpdaterTransport
}

export function registerUpdater(ctx: FeatureContext): void {
  setupEngine(ctx)
  ctx.view.register(() => ({ updater: buildUpdaterView() }))
  ctx.commands.register({
    id: 'updater.check',
    title: 'Check for Updates…',
    category: 'Pola',
    scope: 'any',
    schema: z.object({ interactive: z.boolean().optional() }).optional(),
    run: (args, { source }) =>
      checkForUpdates({ interactive: args?.interactive ?? (source === 'menu' || source === 'keybinding') })
  })
  ctx.commands.register({
    id: 'updater.dismiss',
    title: 'Dismiss update notice',
    category: 'Pola',
    scope: 'any',
    schema: z.undefined(),
    run: () => dismissNotice()
  })
  ctx.commands.register({
    id: 'updater.skipVersion',
    title: 'Skip this update',
    category: 'Pola',
    scope: 'any',
    schema: z.object({ version: z.string().min(1) }),
    run: (args) => skipVersion(args.version)
  })
  ctx.commands.register({
    id: 'updater.setSettings',
    title: 'Update settings',
    category: 'Pola',
    scope: 'any',
    schema: z.object({ autoCheck: z.boolean().optional() }),
    run: (args) => setUpdaterSettings(args)
  })
  ctx.commands.register({
    id: 'updater.openDownloadPage',
    title: 'Open download page',
    category: 'Pola',
    scope: 'any',
    schema: z.undefined(),
    run: () => openDownloadPage()
  })
  ctx.commands.register({
    id: 'updater.openReleaseNotes',
    title: 'Open release notes',
    category: 'Pola',
    scope: 'any',
    schema: z.undefined(),
    run: () => openReleaseNotes()
  })
  ctx.commands.register({
    id: 'updater.debug.setState',
    title: 'Debug: set updater state',
    category: 'Debug',
    scope: 'any',
    schema: z.object({ state: z.enum(DEBUG_UPDATER_STATES) }),
    run: (args) => debugSetState(args.state)
  })
}

export function startUpdater(ctx: FeatureContext): void {
  startEngine(ctx)
}

export function stopUpdater(): void {
  stopEngine()
}
