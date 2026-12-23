import { desktopCapturer } from 'electron'
import { z } from 'zod'

import { isPrivateProfileId } from '@/shared/common/profiles'
import type { ScreenSharePickerView, SiteSettingSectionView, SiteSettingsView } from '@/shared/common/types'
import { isWebUrl, urlHost, urlOrigin } from '@/shared/common/url'
import type { FeatureContext } from '@/shared/main/feature'
import type { SiteSettingsTarget } from '@/shared/main/site-settings'
import { getTabManager } from '@/features/tabs/main'

import { closeOverlay, openOverlay, setupOverlay } from './overlay'

interface SerializedSource {
  id: string
  name: string
  kind: 'screen' | 'window'
  thumbnail: string
  appIcon: string
}

let ctxRef: FeatureContext | null = null
let settingsView: SiteSettingsView | null = null
let currentTarget: SiteSettingsTarget | null = null
let pickerView: ScreenSharePickerView | null = null
let pendingPick: ((sourceId: string | null) => void) | null = null

function buildSections(target: SiteSettingsTarget): SiteSettingSectionView[] {
  if (!ctxRef) {
    return []
  }
  return ctxRef.siteSettings.sections(target)
}

function resetSettings(): void {
  settingsView = null
  currentTarget = null
}

function finishPick(sourceId: string | null): void {
  const resolve = pendingPick
  pendingPick = null
  pickerView = null
  if (!settingsView) {
    closeOverlay(true)
  }
  ctxRef?.ui.notify()
  if (resolve) {
    resolve(sourceId)
  }
}

function openSettings(tabId: string): boolean {
  if (!ctxRef) {
    return false
  }
  const manager = getTabManager()
  const record = manager.getRecord(tabId)
  if (!record || !isWebUrl(record.url)) {
    return false
  }
  const origin = urlOrigin(record.url)
  if (!origin) {
    return false
  }
  const target: SiteSettingsTarget = {
    tabId,
    url: record.url,
    origin,
    host: urlHost(record.url),
    profileId: record.profileId,
    privateProfile: isPrivateProfileId(record.profileId)
  }
  const sections = buildSections(target)
  if (sections.length === 0) {
    return false
  }
  currentTarget = target
  settingsView = {
    tabId,
    site: target.host,
    origin,
    profileId: target.profileId,
    privateProfile: target.privateProfile,
    sections
  }
  if (!openOverlay()) {
    resetSettings()
    ctxRef.ui.notify()
    return false
  }
  ctxRef.ui.notify()
  return true
}

function closeSettings(): boolean {
  if (!settingsView) {
    return false
  }
  resetSettings()
  if (!pickerView) {
    closeOverlay(true)
  }
  ctxRef?.ui.notify()
  return true
}

function changeOption(sectionId: string, optionId: string, value: boolean | 'ask' | 'allow' | 'block'): boolean {
  if (!ctxRef || !currentTarget || !settingsView) {
    return false
  }
  const changed = ctxRef.siteSettings.change(currentTarget, sectionId, optionId, value)
  if (!changed) {
    return false
  }
  const sections = buildSections(currentTarget)
  settingsView = { ...settingsView, sections }
  ctxRef.ui.notify()
  return true
}

async function runAction(sectionId: string, optionId: string): Promise<boolean> {
  if (!ctxRef || !currentTarget || !settingsView) {
    return false
  }
  const target = currentTarget
  const done = await ctxRef.siteSettings.run(target, sectionId, optionId)
  if (done && currentTarget === target) {
    closeSettings()
  }
  return done
}

function serializeSource(source: Electron.DesktopCapturerSource): SerializedSource {
  let kind: 'screen' | 'window' = 'window'
  if (source.id.startsWith('screen:')) {
    kind = 'screen'
  }
  let thumbnail = ''
  if (source.thumbnail && !source.thumbnail.isEmpty()) {
    thumbnail = source.thumbnail.toDataURL()
  }
  let appIcon = ''
  if (source.appIcon && !source.appIcon.isEmpty()) {
    appIcon = source.appIcon.toDataURL()
  }
  return { id: source.id, name: source.name, kind, thumbnail, appIcon }
}

async function listSources(): Promise<SerializedSource[]> {
  const sources = await desktopCapturer.getSources({
    types: ['screen', 'window'],
    thumbnailSize: { width: 320, height: 180 },
    fetchWindowIcons: true
  })
  return sources.map(serializeSource)
}

async function pickSource(audioRequested: boolean): Promise<{ sourceId: string | null }> {
  if (pendingPick) {
    const previous = pendingPick
    pendingPick = null
    previous(null)
  }
  pickerView = { audioRequested }
  const opened = openOverlay()
  if (!opened) {
    pickerView = null
    ctxRef?.ui.notify()
    return { sourceId: null }
  }
  const result = new Promise<{ sourceId: string | null }>((resolve) => {
    pendingPick = (sourceId) => resolve({ sourceId })
  })
  ctxRef?.ui.notify()
  return await result
}

export function registerSiteSettings(ctx: FeatureContext): void {
  ctxRef = ctx
  ctx.view.register(() => ({
    siteSettings: settingsView,
    screenSharePicker: pickerView
  }))
  setupOverlay({
    onOverlayLost: () => {
      const resolve = pendingPick
      pendingPick = null
      pickerView = null
      resetSettings()
      ctx.ui.notify()
      if (resolve) {
        resolve(null)
      }
    }
  })
  ctx.commands.register({
    id: 'siteSettings.open',
    title: 'Open site settings',
    category: 'Navigation',
    scope: 'any',
    schema: z.object({ tabId: z.string() }),
    run: (args) => openSettings(args.tabId)
  })
  ctx.commands.register({
    id: 'siteSettings.close',
    title: 'Close site settings',
    category: 'Navigation',
    scope: 'any',
    schema: z.object({}).strict(),
    run: () => closeSettings()
  })
  ctx.commands.register({
    id: 'siteSettings.setOption',
    title: 'Change site setting',
    category: 'Navigation',
    scope: 'any',
    schema: z.object({
      sectionId: z.string(),
      optionId: z.string(),
      value: z.union([z.boolean(), z.enum(['ask', 'allow', 'block'])])
    }),
    run: (args) => changeOption(args.sectionId, args.optionId, args.value)
  })
  ctx.commands.register({
    id: 'siteSettings.runAction',
    title: 'Run site action',
    category: 'Navigation',
    scope: 'any',
    schema: z.object({ sectionId: z.string(), optionId: z.string() }),
    run: (args) => runAction(args.sectionId, args.optionId)
  })
  ctx.commands.register({
    id: 'siteSettings.pickSource',
    title: 'Choose a screen share source',
    category: 'Navigation',
    scope: 'any',
    schema: z.object({ audioRequested: z.boolean() }),
    run: async (args) => await pickSource(args.audioRequested)
  })
  ctx.commands.register({
    id: 'siteSettings.listSources',
    title: 'List screen share sources',
    category: 'Navigation',
    scope: 'any',
    schema: z.object({}).strict(),
    run: async () => await listSources()
  })
  ctx.commands.register({
    id: 'siteSettings.chooseSource',
    title: 'Choose screen share source',
    category: 'Navigation',
    scope: 'any',
    schema: z.object({ sourceId: z.string() }),
    run: (args) => {
      if (!pickerView || !pendingPick) {
        return false
      }
      finishPick(args.sourceId)
      return true
    }
  })
  ctx.commands.register({
    id: 'siteSettings.cancelPick',
    title: 'Cancel screen share',
    category: 'Navigation',
    scope: 'any',
    schema: z.object({}).strict(),
    run: () => {
      if (!pickerView || !pendingPick) {
        return false
      }
      finishPick(null)
      return true
    }
  })
}
