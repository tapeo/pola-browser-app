import { app } from 'electron'
import { z } from 'zod'
import type { FeatureContext } from '@/shared/main/feature'
import { getMainWindow } from '@/features/shell/main'
import type { DefaultBrowserStatus } from '../shared/types'
import { parseThemeLink } from '@/shared/common/theme-links'
import { LaunchUrlQueue, toFileUrl, toLaunchUrl } from './launch-urls'
import { defaultBrowserDriver } from './platform'

let ctxRef: FeatureContext | null = null
const launchQueue = new LaunchUrlQueue()

async function isDefaultBrowser(): Promise<boolean> {
  return await defaultBrowserDriver.isDefaultBrowser()
}

async function currentBrowserName(): Promise<string | null> {
  try {
    const info = await app.getApplicationInfoForProtocol('https://')
    if (info.name) {
      return info.name
    }
    return null
  } catch {
    return null
  }
}

export async function readDefaultBrowserStatus(): Promise<DefaultBrowserStatus> {
  if (!app.isPackaged) {
    return { state: 'unavailable', currentName: null }
  }
  if (await isDefaultBrowser()) {
    return { state: 'default', currentName: null }
  }
  if (!defaultBrowserDriver.isInApplicationsFolder()) {
    return { state: 'outside-applications', currentName: null }
  }
  const currentName = await currentBrowserName()
  return { state: 'other', currentName }
}

function focusMainWindow(): void {
  const window = getMainWindow()
  if (!window || window.isDestroyed()) {
    return
  }
  if (window.isMinimized()) {
    window.restore()
  }
  window.show()
  window.focus()
}

export async function makeDefaultBrowser(): Promise<boolean> {
  const status = await readDefaultBrowserStatus()
  if (status.state !== 'other') {
    return false
  }
  return await defaultBrowserDriver.setAsDefaultProtocols()
}

export function captureOpenUrls(): void {
  app.on('open-url', (event, url) => {
    event.preventDefault()
    launchQueue.push(url)
  })
  app.on('open-file', (event, filePath) => {
    event.preventDefault()
    const url = toFileUrl(filePath)
    if (url) {
      launchQueue.push(url)
    }
  })
  app.on('second-instance', (_event, argv, workingDirectory) => {
    if (argv.includes('--new-window')) {
      void ctxRef?.commands.execute('window.new', undefined, { source: 'system' })
      return
    }
    let openedAny = false
    for (const arg of argv.slice(1)) {
      const url = toLaunchUrl(arg, workingDirectory)
      if (url) {
        launchQueue.push(url)
        openedAny = true
      }
    }
    if (!openedAny) {
      focusMainWindow()
    }
  })
  for (const arg of process.argv.slice(1)) {
    const url = toLaunchUrl(arg)
    if (url) {
      launchQueue.push(url)
    }
  }
}

function openThemeLink(id: string): void {
  void ctxRef?.commands.execute('themes.openLink', { id }, { source: 'system' }).then((result) => {
    if (!result.ok) {
      ctxRef?.log(`Could not open theme link: ${result.error}`)
    }
  })
}

function openIncomingUrl(url: string): void {
  if (!ctxRef) {
    return
  }
  const themeId = parseThemeLink(url)
  if (themeId) {
    openThemeLink(themeId)
    return
  }
  const window = getMainWindow()
  if (!window || window.isDestroyed()) {
    ctxRef.log(`Dropped incoming URL without a window: ${url}`)
    return
  }
  void ctxRef.commands.execute('tabs.create', { url }, { source: 'system' }).then((result) => {
    if (!result.ok) {
      ctxRef?.log(`Could not open incoming URL: ${result.error}`)
    }
  })
  focusMainWindow()
}

export function registerDefaultBrowser(ctx: FeatureContext): void {
  ctxRef = ctx
  ctx.commands.register({
    id: 'defaultBrowser.status',
    title: 'Check default browser',
    category: 'General',
    scope: 'any',
    schema: z.undefined(),
    run: () => readDefaultBrowserStatus()
  })
  ctx.commands.register({
    id: 'defaultBrowser.set',
    title: 'Make Pola the default browser',
    category: 'General',
    scope: 'any',
    schema: z.undefined(),
    run: () => makeDefaultBrowser()
  })
}

export function startDefaultBrowser(): void {
  defaultBrowserDriver.refreshRegistration?.()
  launchQueue.markReady(openIncomingUrl)
}
