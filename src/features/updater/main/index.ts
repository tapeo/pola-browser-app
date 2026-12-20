import { z } from 'zod'
import type { FeatureContext } from '@/shared/main/feature'
import {
  buildUpdaterView,
  cancelDownload,
  checkForUpdates,
  clearUpdaterTestState,
  DEBUG_UPDATER_STATES,
  debugSetState,
  dismissNotice,
  installAndRestart,
  openDownloadPage,
  openReleaseNotes,
  setUpdaterCapabilityOverride,
  setUpdaterInstallerStub,
  setUpdaterQuitPreparer,
  setUpdaterSettings,
  setUpdaterTransport,
  setupEngine,
  skipVersion,
  startDownload,
  startEngine,
  stopEngine
} from './engine'

export {
  buildUpdaterView,
  clearUpdaterTestState,
  setUpdaterCapabilityOverride,
  setUpdaterInstallerStub,
  setUpdaterQuitPreparer,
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
    run: (args) => checkForUpdates({ interactive: args?.interactive === true })
  })
  ctx.commands.register({
    id: 'updater.download',
    title: 'Download update',
    category: 'Pola',
    scope: 'any',
    schema: z.undefined(),
    run: () => startDownload()
  })
  ctx.commands.register({
    id: 'updater.cancelDownload',
    title: 'Cancel update download',
    category: 'Pola',
    scope: 'any',
    schema: z.undefined(),
    run: () => cancelDownload()
  })
  ctx.commands.register({
    id: 'updater.installAndRestart',
    title: 'Restart to update',
    category: 'Pola',
    scope: 'any',
    schema: z.undefined(),
    run: () => installAndRestart()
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
    schema: z.object({
      autoCheck: z.boolean().optional(),
      autoDownload: z.boolean().optional()
    }),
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
