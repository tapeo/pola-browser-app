import { t } from '@/shared/main/i18n'
import { BrowserWindow, screen } from 'electron'
import { z } from 'zod'
import type { FeatureContext } from '@/shared/main/feature'
import type { SliceHandle } from '@/shared/main/store'
import { cancelLaunchGlow, createAuxiliaryWindow, getMainWindow, getSettings, isMainWindowClosing } from '@/features/shell/main'
import { showStartSurface } from '@/features/navigation/main'
import type { OnboardingOutcome, OnboardingState, OnboardingStatus } from '../shared/types'
import { welcomeBounds } from './bounds'
import { applyOutcomeStatus, resolveStartStatus, shouldAutoOpen } from './status'

const WELCOME_SIZE = { width: 560, height: 720 }

const onboardingSchema: z.ZodType<OnboardingState> = z.object({
  status: z.enum(['pending', 'completed', 'skipped', 'preexisting']),
  updatedAt: z.number().nullable()
})

let ctxRef: FeatureContext | null = null
let handle: SliceHandle<OnboardingState> | null = null
let welcomeWindow: BrowserWindow | null = null
let closedByCommand = false

function currentStatus(): OnboardingStatus {
  if (!handle) {
    return 'pending'
  }
  return handle.get().status
}

function isWelcomeOpen(): boolean {
  return Boolean(welcomeWindow && !welcomeWindow.isDestroyed())
}

function setStatus(status: OnboardingStatus): void {
  if (!handle) {
    return
  }
  if (handle.get().status === status) {
    return
  }
  handle.set({ status, updatedAt: Date.now() })
  ctxRef?.ui.notify()
}

function revealStartSurface(): void {
  if (isMainWindowClosing()) {
    return
  }
  showStartSurface()
}

function handleWelcomeClosed(): void {
  welcomeWindow = null
  const fromCommand = closedByCommand
  closedByCommand = false
  if (!fromCommand && !isMainWindowClosing()) {
    setStatus(applyOutcomeStatus(currentStatus(), 'skipped'))
  }
  revealStartSurface()
  ctxRef?.ui.notify()
}

function openWelcome(): void {
  if (isWelcomeOpen()) {
    const existing = welcomeWindow
    if (existing && !existing.isDestroyed()) {
      existing.focus()
    }
    return
  }
  const main = getMainWindow()
  if (!main || main.isDestroyed()) {
    return
  }
  const mainBounds = main.getBounds()
  const workArea = screen.getDisplayMatching(mainBounds).workArea
  let sidebarWidth = getSettings().sidebarWidth
  if (ctxRef) {
    sidebarWidth = ctxRef.layout.compute().sidebarWidth
  }
  const bounds = welcomeBounds(mainBounds, sidebarWidth, workArea, WELCOME_SIZE)
  const created = createAuxiliaryWindow('welcome', {
    title: t('Welcome to Pola'),
    width: WELCOME_SIZE.width,
    height: WELCOME_SIZE.height,
    minWidth: WELCOME_SIZE.width,
    minHeight: WELCOME_SIZE.height,
    x: bounds.x,
    y: bounds.y,
    trafficLightPosition: { x: 16, y: 15 },
    fixed: true,
    parent: main
  })
  welcomeWindow = created
  created.on('closed', handleWelcomeClosed)
  ctxRef?.events.emit('onboarding.shown')
}

function closeFromCommand(outcome: OnboardingOutcome): void {
  setStatus(applyOutcomeStatus(currentStatus(), outcome))
  if (isWelcomeOpen()) {
    closedByCommand = true
    welcomeWindow?.close()
  } else {
    revealStartSurface()
  }
}

export function registerOnboarding(ctx: FeatureContext): void {
  ctxRef = ctx
  const registered = ctx.store.register<OnboardingState>('onboarding', {
    version: 1,
    schema: onboardingSchema,
    createDefault: () => ({ status: 'pending', updatedAt: null })
  })
  handle = registered
  ctx.view.register(() => ({
    onboarding: { status: currentStatus(), open: isWelcomeOpen() }
  }))
  ctx.commands.register({
    id: 'onboarding.open',
    title: 'Show welcome',
    category: 'Pola',
    scope: 'any',
    schema: z.undefined(),
    run: () => {
      openWelcome()
      return true
    }
  })
  ctx.commands.register({
    id: 'onboarding.close',
    title: 'Close welcome',
    category: 'Pola',
    scope: 'any',
    schema: z.object({
      outcome: z.enum(['completed', 'skipped'])
    }),
    run: (args) => {
      closeFromCommand(args.outcome)
      return true
    }
  })
}

export function startOnboarding(ctx: FeatureContext): void {
  ctxRef = ctx
  if (!handle) {
    return
  }
  const restored = ctx.store.isRestored('onboarding')
  const spacesRestored = ctx.store.isRestored('spaces')
  const stored = handle.get()
  const resolved = resolveStartStatus(stored.status, restored, spacesRestored)
  if (!restored || resolved !== stored.status) {
    handle.set({ status: resolved, updatedAt: stored.updatedAt })
  }
  if (!shouldAutoOpen(resolved, process.env)) {
    return
  }
  cancelLaunchGlow()
  const main = getMainWindow()
  if (!main || main.isDestroyed()) {
    return
  }
  if (main.isVisible()) {
    openWelcome()
    return
  }
  const onShown = (): void => {
    if (!isWelcomeOpen() && !isMainWindowClosing()) {
      openWelcome()
    }
  }
  main.once('show', onShown)
  main.once('ready-to-show', onShown)
  setImmediate(() => {
    if (main.isVisible()) {
      onShown()
    }
  })
}
