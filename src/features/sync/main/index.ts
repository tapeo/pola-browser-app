import { z } from 'zod'
import type { FeatureContext } from '@/shared/main/feature'
import {
  buildSyncView,
  changePassphrase,
  flushBeforeQuit as flushSyncBeforeQuit,
  forgetLocalPassphrase,
  runSync,
  setEnabled,
  setPassphrase,
  setSyncAuthState,
  setSyncTransport,
  clearSyncTestState,
  setupEngine,
  signIn,
  signOut,
  startEngine,
  stopEngine
} from './engine'

export { setSyncAuthState, setSyncTransport, clearSyncTestState, flushSyncBeforeQuit }

export function registerSync(ctx: FeatureContext): void {
  setupEngine(ctx)
  ctx.view.register(() => ({ sync: buildSyncView() }))
  ctx.commands.register({
    id: 'sync.setEnabled',
    title: 'Enable cloud sync',
    category: 'Sync',
    scope: 'any',
    schema: z.object({ enabled: z.boolean() }),
    run: (args) => setEnabled(args.enabled)
  })
  ctx.commands.register({
    id: 'sync.signIn',
    title: 'Sign in to Google',
    category: 'Sync',
    scope: 'any',
    schema: z.undefined(),
    run: () => signIn()
  })
  ctx.commands.register({
    id: 'sync.setPassphrase',
    title: 'Set encryption passphrase',
    category: 'Sync',
    scope: 'any',
    schema: z.object({ passphrase: z.string(), confirmation: z.string() }),
    run: (args) => setPassphrase(args.passphrase, args.confirmation)
  })
  ctx.commands.register({
    id: 'sync.changePassphrase',
    title: 'Change encryption passphrase',
    category: 'Sync',
    scope: 'any',
    schema: z.object({ passphrase: z.string(), confirmation: z.string() }),
    run: (args) => changePassphrase(args.passphrase, args.confirmation)
  })
  ctx.commands.register({
    id: 'sync.forgetPassphrase',
    title: 'Forget encryption passphrase',
    category: 'Sync',
    scope: 'any',
    schema: z.undefined(),
    run: () => forgetLocalPassphrase()
  })
  ctx.commands.register({
    id: 'sync.signOut',
    title: 'Sign out of Google',
    category: 'Sync',
    scope: 'any',
    schema: z.undefined(),
    run: () => signOut()
  })
  ctx.commands.register({
    id: 'sync.now',
    title: 'Sync now',
    category: 'Sync',
    scope: 'any',
    schema: z.undefined(),
    run: () => {
      void runSync('now')
      return true
    }
  })
  ctx.commands.register({
    id: 'sync.upload',
    title: 'Upload to Drive',
    category: 'Sync',
    scope: 'any',
    schema: z.undefined(),
    run: () => {
      void runSync('upload')
      return true
    }
  })
  ctx.commands.register({
    id: 'sync.download',
    title: 'Download from Drive',
    category: 'Sync',
    scope: 'any',
    schema: z.undefined(),
    run: () => {
      void runSync('download')
      return true
    }
  })
}

export function startSync(ctx: FeatureContext): void {
  startEngine(ctx)
}

export function stopSync(): void {
  stopEngine()
}
