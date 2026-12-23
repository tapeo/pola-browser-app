import { z } from 'zod'
import type { Feature, FeatureContext } from '@/shared/main/feature'
import { registerAppearance, startAppearance, stopAppearance } from '@/features/appearance/main'
import { registerThemes, startThemes, stopThemes } from '@/features/themes/main'
import { registerShell, startShell } from '@/features/shell/main'
import { registerProfiles, startProfiles } from '@/features/profiles/main'
import { registerPermissions } from '@/features/permissions/main'
import { registerWebAuthn } from '@/features/webauthn/main'
import { registerDownloads, startDownloads } from '@/features/downloads/main'
import { registerExtensions, startExtensions } from '@/features/extensions/main'
import { registerTabs, startTabs } from '@/features/tabs/main'
import { registerSiteSettings } from '@/features/site-settings/main'
import { registerSpacesFeature, startSpacesFeature, stopSpacesFeature } from '@/features/spaces/main'
import { registerNavigation, startNavigation } from '@/features/navigation/main'
import { registerLinkPreview, startLinkPreview, stopLinkPreview } from '@/features/link-preview/main'
import { registerFind } from '@/features/find/main'
import { registerReader } from '@/features/reader/main'
import { registerMedia, startMedia } from '@/features/media/main'
import { registerSidePanel } from '@/features/side-panel/main'
import { registerKeybindings, startKeybindings, stopKeybindings } from '@/features/keybindings/main'
const importArgsSchema = z.object({ profileKey: z.string().optional() }).optional()

function registerLazyZenImport(ctx: FeatureContext): void {
  ctx.commands.register({
    id: 'zenImport.scan',
    title: 'Check Zen Browser data',
    category: 'Import',
    scope: 'any',
    schema: importArgsSchema,
    run: async (args) => {
      const mod = await import('@/features/zen-import/main')
      return mod.scanZenImport((args as { profileKey?: string } | undefined)?.profileKey)
    }
  })
  ctx.commands.register({
    id: 'zenImport.run',
    title: 'Import from Zen Browser',
    category: 'Import',
    scope: 'any',
    schema: importArgsSchema,
    run: async (args) => {
      const mod = await import('@/features/zen-import/main')
      return mod.runZenImport((args as { profileKey?: string } | undefined)?.profileKey)
    }
  })
  ctx.commands.register({
    id: 'zenImport.openAccessSettings',
    title: 'Open Files & Folders settings',
    category: 'Import',
    scope: 'any',
    schema: z.undefined(),
    run: async () => {
      const mod = await import('@/features/zen-import/main')
      await mod.openZenImportAccessSettings()
      return true
    }
  })
}

function registerLazyArcImport(ctx: FeatureContext): void {
  ctx.commands.register({
    id: 'arcImport.scan',
    title: 'Check Arc data',
    category: 'Import',
    scope: 'any',
    schema: importArgsSchema,
    run: async (args) => {
      const mod = await import('@/features/arc-import/main')
      return mod.scanArcImport((args as { profileKey?: string } | undefined)?.profileKey)
    }
  })
  ctx.commands.register({
    id: 'arcImport.run',
    title: 'Import from Arc',
    category: 'Import',
    scope: 'any',
    schema: importArgsSchema,
    run: async (args) => {
      const mod = await import('@/features/arc-import/main')
      return mod.runArcImport((args as { profileKey?: string } | undefined)?.profileKey)
    }
  })
  ctx.commands.register({
    id: 'arcImport.openAccessSettings',
    title: 'Open Files & Folders settings',
    category: 'Import',
    scope: 'any',
    schema: z.undefined(),
    run: async () => {
      const mod = await import('@/features/arc-import/main')
      await mod.openArcImportAccessSettings()
      return true
    }
  })
}

function registerLazyChromeImport(ctx: FeatureContext): void {
  ctx.commands.register({
    id: 'chromeImport.scan',
    title: 'Check Chrome bookmarks',
    category: 'Import',
    scope: 'any',
    schema: importArgsSchema,
    run: async (args) => {
      const mod = await import('@/features/chrome-import/main')
      return mod.scanChromeImport((args as { profileKey?: string } | undefined)?.profileKey)
    }
  })
  ctx.commands.register({
    id: 'chromeImport.run',
    title: 'Import from Chrome',
    category: 'Import',
    scope: 'any',
    schema: importArgsSchema,
    run: async (args) => {
      const mod = await import('@/features/chrome-import/main')
      return mod.runChromeImport((args as { profileKey?: string } | undefined)?.profileKey)
    }
  })
  ctx.commands.register({
    id: 'chromeImport.openAccessSettings',
    title: 'Open Files & Folders settings',
    category: 'Import',
    scope: 'any',
    schema: z.undefined(),
    run: async () => {
      const mod = await import('@/features/chrome-import/main')
      await mod.openChromeImportAccessSettings()
      return true
    }
  })
}

function registerLazySafariImport(ctx: FeatureContext): void {
  ctx.commands.register({
    id: 'safariImport.scan',
    title: 'Check Safari bookmarks',
    category: 'Import',
    scope: 'any',
    schema: z.undefined(),
    run: async () => {
      const mod = await import('@/features/safari-import/main')
      return mod.scanSafariImport()
    }
  })
  ctx.commands.register({
    id: 'safariImport.run',
    title: 'Import from Safari',
    category: 'Import',
    scope: 'any',
    schema: z.undefined(),
    run: async () => {
      const mod = await import('@/features/safari-import/main')
      return mod.runSafariImport()
    }
  })
  ctx.commands.register({
    id: 'safariImport.openAccessSettings',
    title: 'Open Full Disk Access settings',
    category: 'Import',
    scope: 'any',
    schema: z.undefined(),
    run: async () => {
      const mod = await import('@/features/safari-import/main')
      await mod.openSafariImportAccessSettings()
      return true
    }
  })
}
import { registerSuggestions, startSuggestions, stopSuggestions } from '@/features/suggestions/main'
import { registerDefaultBrowser, startDefaultBrowser } from '@/features/default-browser/main'
import { registerStatistics, startStatistics, stopStatistics } from '@/features/statistics/main'
import { registerHistory, startHistory, stopHistory } from '@/features/history/main'
import { registerOnboarding, startOnboarding } from '@/features/onboarding/main'
import { registerSync, startSync, stopSync } from '@/features/sync/main'
import { registerLicense, startLicense, stopLicense } from '@/features/license/main'
import { registerMemory } from '@/features/memory/main'
import { registerDrm } from '@/features/drm/main'
import { registerBrowsingData } from '@/features/browsing-data/main'
import { registerUpdater, startUpdater, stopUpdater } from '@/features/updater/main'
import { registerPasswords, startPasswords, stopPasswords } from '@/features/passwords/main'
import { registerNotifications, startNotifications, stopNotifications } from '@/features/notifications/main'
import { registerWebPush, startWebPush, stopWebPush } from '@/features/web-push/main'

export function buildFeatures(): Feature[] {
  return [
    {
      name: 'appearance',
      setup: (ctx: FeatureContext) => registerAppearance(ctx),
      start: () => startAppearance(),
      stop: () => stopAppearance()
    },
    {
      name: 'themes',
      setup: (ctx: FeatureContext) => registerThemes(ctx),
      start: () => startThemes(),
      stop: () => stopThemes()
    },
    {
      name: 'keybindings',
      setup: (ctx: FeatureContext) => registerKeybindings(ctx),
      start: () => startKeybindings(),
      stop: () => stopKeybindings()
    },
    { name: 'shell', setup: (ctx: FeatureContext) => registerShell(ctx), start: (ctx: FeatureContext) => startShell(ctx) },
    { name: 'profiles', setup: (ctx: FeatureContext) => registerProfiles(ctx), start: () => startProfiles() },
    {
      name: 'suggestions',
      setup: (ctx: FeatureContext) => registerSuggestions(ctx),
      start: (ctx: FeatureContext) => startSuggestions(ctx),
      stop: () => stopSuggestions(),
      deferred: true
    },
    { name: 'permissions', setup: (ctx: FeatureContext) => registerPermissions(ctx) },
    { name: 'webauthn', setup: (ctx: FeatureContext) => registerWebAuthn(ctx) },
    { name: 'downloads', setup: (ctx: FeatureContext) => registerDownloads(ctx), start: () => startDownloads() },
    { name: 'extensions', setup: (ctx: FeatureContext) => registerExtensions(ctx), start: () => startExtensions() },
    { name: 'tabs', setup: (ctx: FeatureContext) => registerTabs(ctx), start: () => startTabs() },
    { name: 'site-settings', setup: (ctx: FeatureContext) => registerSiteSettings(ctx) },
    {
      name: 'passwords',
      setup: (ctx: FeatureContext) => registerPasswords(ctx),
      start: () => startPasswords(),
      stop: () => stopPasswords()
    },
    {
      name: 'spaces',
      setup: (ctx: FeatureContext) => registerSpacesFeature(ctx),
      start: () => startSpacesFeature(),
      stop: () => stopSpacesFeature()
    },
    { name: 'zen-import', setup: (ctx: FeatureContext) => registerLazyZenImport(ctx) },
    { name: 'arc-import', setup: (ctx: FeatureContext) => registerLazyArcImport(ctx) },
    { name: 'chrome-import', setup: (ctx: FeatureContext) => registerLazyChromeImport(ctx) },
    { name: 'safari-import', setup: (ctx: FeatureContext) => registerLazySafariImport(ctx) },
    { name: 'navigation', setup: (ctx: FeatureContext) => registerNavigation(ctx), start: (ctx: FeatureContext) => startNavigation(ctx) },
    {
      name: 'link-preview',
      setup: (ctx: FeatureContext) => registerLinkPreview(ctx),
      start: (ctx: FeatureContext) => startLinkPreview(ctx),
      stop: () => stopLinkPreview()
    },
    { name: 'find', setup: (ctx: FeatureContext) => registerFind(ctx) },
    { name: 'reader', setup: (ctx: FeatureContext) => registerReader(ctx) },
    { name: 'media', setup: (ctx: FeatureContext) => registerMedia(ctx), start: () => startMedia() },
    { name: 'notifications', setup: (ctx: FeatureContext) => registerNotifications(ctx), start: () => startNotifications(), stop: () => stopNotifications() },
    { name: 'web-push', setup: (ctx: FeatureContext) => registerWebPush(ctx), start: () => startWebPush(), stop: () => stopWebPush() },
    { name: 'drm', setup: (ctx: FeatureContext) => registerDrm(ctx) },
    { name: 'browsing-data', setup: (ctx: FeatureContext) => registerBrowsingData(ctx) },
    { name: 'side-panel', setup: (ctx: FeatureContext) => registerSidePanel(ctx) },
    { name: 'memory', setup: (ctx: FeatureContext) => registerMemory(ctx) },
    { name: 'default-browser', setup: (ctx: FeatureContext) => registerDefaultBrowser(ctx), start: () => startDefaultBrowser() },
    {
      name: 'statistics',
      setup: (ctx: FeatureContext) => registerStatistics(ctx),
      start: (ctx: FeatureContext) => startStatistics(ctx),
      stop: () => stopStatistics(),
      deferred: true
    },
    {
      name: 'history',
      setup: (ctx: FeatureContext) => registerHistory(ctx),
      start: (ctx: FeatureContext) => startHistory(ctx),
      stop: () => stopHistory(),
      deferred: true
    },
    {
      name: 'onboarding',
      setup: (ctx: FeatureContext) => registerOnboarding(ctx),
      start: (ctx: FeatureContext) => startOnboarding(ctx)
    },
    {
      name: 'sync',
      setup: (ctx: FeatureContext) => registerSync(ctx),
      start: (ctx: FeatureContext) => startSync(ctx),
      stop: () => stopSync()
    },
    {
      name: 'license',
      setup: (ctx: FeatureContext) => registerLicense(ctx),
      start: (ctx: FeatureContext) => startLicense(ctx),
      stop: () => stopLicense()
    },
    {
      name: 'updater',
      setup: (ctx: FeatureContext) => registerUpdater(ctx),
      start: (ctx: FeatureContext) => startUpdater(ctx),
      stop: () => stopUpdater(),
      deferred: true
    }
  ]
}
