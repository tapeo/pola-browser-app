import { t } from '@/shared/main/i18n'
import path from 'node:path'

import { app, clipboard, nativeTheme, shell } from 'electron'
import { z } from 'zod'

import { THEME_GALLERY_ORIGIN } from '@/shared/common/theme-links'
import { createDefaultThemeLayoutValues } from '@/shared/common/themeLayout'
import type {
  ThemeCssRecipe,
  ThemeImportConflictMode,
  ThemeImportResult,
  ThemeLayoutView,
  ThemeMode,
  ThemeSlot,
  ThemeSlotStatus,
  ThemeSummary,
  ThemesViewState
} from '@/shared/common/types'
import type { FeatureContext } from '@/shared/main/feature'
import type { SliceHandle } from '@/shared/main/store'

import { createThemeFile, duplicateThemeFile, openCreatedFile, openUserThemeFile, openThemesFolder } from './actions'
import { SYSTEM_THEME, getBuiltinThemes } from './builtins'
import { registerThemeCommands } from './commands'
import { prepareThemeImport, writeImportedTheme } from './import'
import type { PreparedThemeImport } from './import'
import { ThemeLinkRequests } from './link-request'
import { splitCssLines } from './css'
import { GUIDE_FILE_NAME, SCHEMA_FILE_NAME, ensureThemesDir, scanThemes, uniqueUserThemeId, watchThemesDir, writeFileIfChanged } from './files'
import { buildThemeGuide, extractCssRecipes } from './guide'
import type { CssRecipe } from './guide'
import { createErrorTheme, parseThemeFile } from './parse'
import type { ParsedTheme } from './parse'
import type { ThemesSlice } from './slots'
import { confirmAndTrashTheme } from './remove'
import { resolveTheme } from './resolve'
import { buildThemeJsonSchema } from './schema'
import { DEFAULT_THEME_ID, DEFAULT_THEMES_SLICE, currentThemeId, legacySelection, migrateThemesSlice, modeAfterSelection, pickSlotTheme, selectionAfterRemoval } from './slots'
import { buildSummaries } from './summaries'
import { RETIRED_THEME_IDS, SYSTEM_THEME_ID } from './tokens'

const themesSchema = z.object({
  mode: z.enum(['system', 'light', 'dark']),
  lightId: z.string(),
  darkId: z.string(),
  legacyId: z.string().optional(),
  customCss: z.boolean().optional(),
  restoreMode: z.enum(['system', 'light', 'dark']).optional()
})

let ctxRef: FeatureContext | null = null
let linkRequests: ThemeLinkRequests | null = null
let sliceHandle: SliceHandle<ThemesSlice> | null = null
let themesDir = ''
let mode: ThemeMode = 'system'
let restoreMode: ThemeMode | undefined
let customCssEnabled = true
let cachedRecipes: CssRecipe[] | null = null
let lightId = DEFAULT_THEME_ID
let darkId = DEFAULT_THEME_ID
let lightStatus: ThemeSlotStatus = 'ok'
let darkStatus: ThemeSlotStatus = 'ok'
let slot: ThemeSlot = 'light'
let resolvedId = DEFAULT_THEME_ID
let builtinThemes: ParsedTheme[] = []
let userThemes: ParsedTheme[] = []
let allThemes: ParsedTheme[] = []
let summaries: ThemeSummary[] = []
let userFileNames = new Map<string, string>()
let validCache = new Map<string, ParsedTheme>()
let currentVars: Record<string, string> = {}
let currentIcons: Record<string, string> = {}
let currentLayout: ThemeLayoutView = { ...createDefaultThemeLayoutValues(), sidebarPosition: 'left', density: 'comfortable' }
let currentCss = ''
let stateKey = ''
let revision = 0
let stopWatch: (() => void) | null = null
let docsTimer: ReturnType<typeof setTimeout> | null = null
let recomputing = false
let pendingRecompute = false

function errorThemeForEntry(fileName: string, message: string): ParsedTheme {
  let id = fileName
  if (fileName.endsWith('.json')) {
    id = fileName.slice(0, -5)
  }
  return createErrorTheme(id, id, message)
}

function findTheme(id: string): ParsedTheme | null {
  for (const theme of allThemes) {
    if (theme.id === id) {
      return theme
    }
  }
  return null
}

function findSummary(id: string): ThemeSummary | null {
  for (const summary of summaries) {
    if (summary.id === id) {
      return summary
    }
  }
  return null
}

function pxRadiusValue(value: string | undefined): number | null {
  if (value === undefined) {
    return null
  }
  const match = /^(\d+(?:\.\d+)?)px$/.exec(value.trim())
  if (!match) {
    return null
  }
  const px = Number(match[1])
  if (!Number.isFinite(px)) {
    return null
  }
  return Math.max(0, Math.min(24, Math.round(px)))
}

function contentRadiusForTheme(vars: Record<string, string>): number {
  const direct = pxRadiusValue(vars['content-radius'])
  if (direct !== null) {
    return direct
  }
  const large = pxRadiusValue(vars['radius-lg'])
  if (large !== null) {
    return large
  }
  return 10
}

function persistSelection(): void {
  if (!sliceHandle) {
    return
  }
  sliceHandle.update((draft) => {
    draft.mode = mode
    draft.lightId = lightId
    draft.darkId = darkId
    if (restoreMode === undefined) {
      delete draft.restoreMode
    } else {
      draft.restoreMode = restoreMode
    }
    if (draft.legacyId !== undefined) {
      delete draft.legacyId
    }
  })
}

function recompute(): void {
  if (recomputing) {
    pendingRecompute = true
    return
  }
  recomputing = true
  if (nativeTheme.themeSource !== mode) {
    nativeTheme.themeSource = mode
  }
  const dark = nativeTheme.shouldUseDarkColors
  let nextSlot: ThemeSlot = 'light'
  if (dark) {
    nextSlot = 'dark'
  }
  const lightPick = pickSlotTheme(lightId, 'light', findTheme, validCache)
  const darkPick = pickSlotTheme(darkId, 'dark', findTheme, validCache)
  let effectivePick = lightPick
  if (nextSlot === 'dark') {
    effectivePick = darkPick
  }
  const resolved = resolveTheme(effectivePick.theme, dark, { customCss: customCssEnabled })
  const builtinIds = new Set<string>()
  for (const theme of builtinThemes) {
    builtinIds.add(theme.id)
  }
  const nextSummaries = buildSummaries(allThemes, builtinIds, userFileNames)
  const nextKey = JSON.stringify({
    revision,
    mode,
    restoreMode,
    customCss: customCssEnabled,
    lightId,
    darkId,
    lightStatus: lightPick.status,
    darkStatus: darkPick.status,
    slot: nextSlot,
    resolvedId: effectivePick.theme.id,
    vars: resolved.vars,
    icons: resolved.icons,
    layout: resolved.layout,
    material: resolved.material,
    css: resolved.css,
    summaries: nextSummaries
  })
  if (nextKey !== stateKey) {
    stateKey = nextKey
    slot = nextSlot
    lightStatus = lightPick.status
    darkStatus = darkPick.status
    resolvedId = effectivePick.theme.id
    summaries = nextSummaries
    currentVars = resolved.vars
    currentIcons = resolved.icons
    currentLayout = resolved.layout
    currentCss = resolved.css
    ctxRef?.layout.setSidebarPosition(resolved.layout.sidebarPosition)
    ctxRef?.layout.setContentRadius(contentRadiusForTheme(resolved.vars))
    ctxRef?.events.emit('theme.updated', {
      dark,
      vars: resolved.vars,
      material: resolved.material
    })
    ctxRef?.ui.notify()
  }
  recomputing = false
  if (pendingRecompute) {
    pendingRecompute = false
    recompute()
  }
}

function reservedThemeIds(): Set<string> {
  const reservedIds = new Set<string>([SYSTEM_THEME_ID])
  for (const theme of builtinThemes) {
    reservedIds.add(theme.id)
  }
  for (const id of Object.keys(RETIRED_THEME_IDS)) {
    reservedIds.add(id)
  }
  return reservedIds
}

function rescan(): void {
  const reservedIds = reservedThemeIds()
  const scan = scanThemes(themesDir)
  const parsed: ParsedTheme[] = []
  const currentFileNames = new Map<string, string>()
  const seen = new Set<string>()
  for (const entry of scan.files) {
    let theme: ParsedTheme
    if (entry.error !== null) {
      theme = errorThemeForEntry(entry.fileName, entry.error)
    } else {
      let text = ''
      if (entry.text !== null) {
        text = entry.text
      }
      theme = parseThemeFile(entry.fileName, text)
    }
    const uniqueId = uniqueUserThemeId(theme.id, entry.fileName, reservedIds)
    if (uniqueId !== theme.id) {
      theme = { ...theme, id: uniqueId }
    }
    seen.add(theme.id)
    currentFileNames.set(theme.id, entry.fileName)
    if (theme.status !== 'error') {
      validCache.set(theme.id, theme)
    }
    parsed.push(theme)
  }
  for (const id of [...validCache.keys()]) {
    if (!seen.has(id)) {
      validCache.delete(id)
    }
  }
  userFileNames = currentFileNames
  userThemes = parsed
  allThemes = [SYSTEM_THEME, ...builtinThemes, ...userThemes]
  revision += 1
  recompute()
}

function buildView(): ThemesViewState {
  const cloned: ThemeSummary[] = []
  for (const summary of summaries) {
    const copy: ThemeSummary = {
      ...summary,
      supports: [...summary.supports],
      issues: [...summary.issues],
      swatches: { light: [...summary.swatches.light], dark: [...summary.swatches.dark] }
    }
    cloned.push(copy)
  }
  let link = null
  if (linkRequests) {
    link = linkRequests.view()
  }
  return {
    link,
    mode,
    modeForced: restoreMode !== undefined,
    slot,
    lightId,
    darkId,
    lightStatus,
    darkStatus,
    resolvedId,
    revision,
    dir: themesDir,
    customCss: customCssEnabled,
    themes: cloned,
    vars: { ...currentVars },
    icons: { ...currentIcons },
    layout: { ...currentLayout, sidebarOrder: [...currentLayout.sidebarOrder], hiddenParts: [...currentLayout.hiddenParts] },
    css: currentCss
  }
}

function selectTheme(id: string, targetSlot?: ThemeSlot): string {
  const summary = findSummary(id)
  if (!summary) {
    throw new Error(t('Unknown theme: {id}', { id }))
  }
  if (summary.status === 'error') {
    throw new Error(t('Theme {id} has errors', { id }))
  }
  if (targetSlot) {
    if (!summary.supports.includes(targetSlot)) {
      throw new Error(t('Theme {id} does not support {slot} mode', { id, slot: targetSlot }))
    }
    if (targetSlot === 'light') {
      lightId = id
    } else {
      darkId = id
    }
  } else {
    if (summary.supports.includes('light')) {
      lightId = id
    }
    if (summary.supports.includes('dark')) {
      darkId = id
    }
    const next = modeAfterSelection({ mode, restoreMode }, slot, summary.supports)
    mode = next.mode
    restoreMode = next.restoreMode
  }
  persistSelection()
  recompute()
  return id
}

function setThemeMode(next: ThemeMode): ThemeMode {
  mode = next
  restoreMode = undefined
  persistSelection()
  recompute()
  return next
}

function setCustomCss(enabled: boolean): boolean {
  customCssEnabled = enabled
  if (sliceHandle) {
    sliceHandle.update((draft) => {
      draft.customCss = enabled
    })
  }
  recompute()
  return enabled
}

function toggleCustomCss(): boolean {
  return setCustomCss(!customCssEnabled)
}

function createTheme(): string {
  const created = createThemeFile(themesDir)
  rescan()
  selectTheme(created.id)
  openCreatedFile(created.filePath)
  return created.filePath
}

function duplicateTheme(sourceId: string): string {
  const source = findTheme(sourceId)
  if (!source) {
    throw new Error(t('Unknown theme: {id}', { id: sourceId }))
  }
  if (source.id === SYSTEM_THEME_ID) {
    throw new Error(t('System theme cannot be duplicated'))
  }
  if (source.status === 'error') {
    throw new Error(t('Error themes cannot be duplicated'))
  }
  const occupiesLight = lightId === sourceId
  const occupiesDark = darkId === sourceId
  const created = duplicateThemeFile(themesDir, source)
  rescan()
  if (occupiesLight || occupiesDark) {
    if (occupiesLight) {
      lightId = created.id
    }
    if (occupiesDark) {
      darkId = created.id
    }
    persistSelection()
    recompute()
  } else {
    selectTheme(created.id)
  }
  openCreatedFile(created.filePath)
  return created.filePath
}

async function removeTheme(id: string): Promise<boolean> {
  const summary = findSummary(id)
  if (!summary) {
    throw new Error(t('Unknown theme: {id}', { id }))
  }
  if (summary.source !== 'user' || summary.fileName === undefined) {
    throw new Error(t('Only user themes have a file'))
  }
  const inUse = lightId === id || darkId === id
  const removed = await confirmAndTrashTheme(themesDir, { name: summary.name, fileName: summary.fileName, inUse })
  if (!removed) {
    return false
  }
  const next = selectionAfterRemoval({ mode, restoreMode, lightId, darkId }, id)
  mode = next.mode
  restoreMode = next.restoreMode
  lightId = next.lightId
  darkId = next.darkId
  persistSelection()
  rescan()
  return true
}

function openThemeFileCommand(id: string): boolean {
  const summary = findSummary(id)
  if (!summary) {
    throw new Error(t('Unknown theme: {id}', { id }))
  }
  openUserThemeFile(themesDir, summary)
  return true
}

function openThemesFolderCommand(): boolean {
  openThemesFolder(themesDir)
  return true
}

function openThemeGalleryCommand(): boolean {
  if (!ctxRef) {
    return false
  }
  const ctx = ctxRef
  // The gallery opens in a Pola tab: the default browser may be another one, and a link there could not reach this app.
  void ctx.commands.execute('tabs.create', { url: `${themesOrigin()}/themes` }, { source: 'system' }).then((result) => {
    if (!result.ok) {
      void shell.openExternal(`${THEME_GALLERY_ORIGIN}/themes`)
      return
    }
    void ctx.commands.execute('shell.focusMainWindow', undefined, { source: 'system' })
  })
  return true
}

function themeGuide(): string {
  return buildThemeGuide()
}

function copyThemeGuide(): boolean {
  clipboard.writeText(buildThemeGuide())
  return true
}

function themeRecipes(): ThemeCssRecipe[] {
  if (cachedRecipes === null) {
    cachedRecipes = extractCssRecipes(buildThemeGuide())
  }
  return cachedRecipes.map((recipe) => ({ ...recipe }))
}

function copyThemeRecipe(index: number, format: 'css' | 'json'): boolean {
  const recipes = themeRecipes()
  const recipe = recipes[index]
  if (!recipe) {
    throw new Error(t('Unknown recipe: {index}', { index }))
  }
  if (format === 'json') {
    clipboard.writeText(JSON.stringify(splitCssLines(recipe.css), null, 2))
    return true
  }
  clipboard.writeText(recipe.css)
  return true
}

function importTheme(text: string, onConflict: ThemeImportConflictMode): ThemeImportResult {
  const prepared = prepareThemeImport(text)
  if (!prepared.ok) {
    return { status: 'invalid', issues: prepared.issues }
  }
  const result = writeImportedTheme(themesDir, prepared, onConflict, reservedThemeIds())
  if (result.status !== 'added') {
    return result
  }
  rescan()
  if (!result.replaced || (lightId !== result.id && darkId !== result.id)) {
    selectTheme(result.id)
  }
  return result
}

function themesOrigin(): string {
  const override = process.env.POLA_THEMES_ORIGIN
  if (override && (!app.isPackaged || process.env.POLA_E2E === '1')) {
    return override
  }
  return THEME_GALLERY_ORIGIN
}

function writeLinkTheme(prepared: PreparedThemeImport, onConflict: ThemeImportConflictMode): ThemeImportResult {
  const result = writeImportedTheme(themesDir, prepared, onConflict, reservedThemeIds())
  if (result.status === 'added') {
    rescan()
    selectTheme(result.id)
  }
  return result
}

function createLinkRequests(ctx: FeatureContext): ThemeLinkRequests {
  return new ThemeLinkRequests({
    themesDir: () => themesDir,
    reservedIds: reservedThemeIds,
    builtinSummary: (id) => {
      if (!builtinThemes.some((theme) => theme.id === id)) {
        return null
      }
      return findSummary(id)
    },
    userThemeFiles: () => [...userFileNames.values()],
    summarize: (theme) => buildSummaries([theme], new Set(), new Map())[0],
    openSettings: () => {
      void ctx.commands.execute('shell.openSettings', { section: 'appearance' }, { source: 'system' })
    },
    notify: () => ctx.ui.notify(),
    selectTheme: (id) => {
      selectTheme(id)
    },
    writeTheme: writeLinkTheme,
    origin: themesOrigin
  })
}

function openThemeLink(id: string): boolean {
  if (!linkRequests) {
    return false
  }
  void linkRequests.open(id)
  return true
}

function applyThemeLink(onConflict: ThemeImportConflictMode | undefined): ThemeImportResult {
  if (!linkRequests) {
    return { status: 'invalid', issues: ['No theme is waiting to be added'] }
  }
  return linkRequests.apply(onConflict)
}

function cancelThemeLink(): boolean {
  linkRequests?.cancel()
  return true
}

export function registerThemes(ctx: FeatureContext): void {
  ctxRef = ctx
  linkRequests = createLinkRequests(ctx)
  ctx.events.on('settings.closed', () => {
    linkRequests?.cancel()
  })
  ctx.events.on('onboarding.shown', () => {
    if (linkRequests?.isOpen()) {
      void ctx.commands.execute('shell.openSettings', { section: 'appearance' }, { source: 'system' })
    }
  })
  sliceHandle = ctx.store.register<ThemesSlice>('themes', {
    version: 2,
    schema: themesSchema,
    createDefault: () => ({ ...DEFAULT_THEMES_SLICE }),
    migrate: migrateThemesSlice
  })
  ctx.view.register(() => ({ themes: buildView() }))
  registerThemeCommands(ctx, {
    selectTheme,
    setThemeMode,
    createTheme,
    duplicateTheme,
    removeTheme,
    openThemeFile: openThemeFileCommand,
    openThemesFolder: openThemesFolderCommand,
    openGallery: openThemeGalleryCommand,
    openLink: openThemeLink,
    applyLink: applyThemeLink,
    cancelLink: cancelThemeLink,
    themeGuide,
    copyThemeGuide,
    themeRecipes,
    copyThemeRecipe,
    setCustomCss,
    toggleCustomCss,
    importTheme
  })
}

function onNativeThemeUpdated(): void {
  recompute()
}

export function startThemes(): void {
  themesDir = path.join(app.getPath('userData'), 'themes')
  ensureThemesDir(themesDir)
  if (docsTimer) {
    clearTimeout(docsTimer)
  }
  docsTimer = setTimeout(() => {
    docsTimer = null
    try {
      writeFileIfChanged(themesDir, SCHEMA_FILE_NAME, `${JSON.stringify(buildThemeJsonSchema(), null, 2)}\n`)
      writeFileIfChanged(themesDir, GUIDE_FILE_NAME, buildThemeGuide())
    } catch (error) {
      console.error('[pola] could not write the theme guide', error)
    }
  }, 1000)
  builtinThemes = getBuiltinThemes()
  let storedLegacyId: string | null = null
  if (sliceHandle) {
    const stored = sliceHandle.get()
    mode = stored.mode
    restoreMode = stored.restoreMode
    customCssEnabled = stored.customCss !== false
    lightId = stored.lightId
    darkId = stored.darkId
    if (stored.legacyId !== undefined) {
      storedLegacyId = stored.legacyId
    }
  }
  rescan()
  const userIds = new Set(userFileNames.keys())
  const nextLightId = currentThemeId(lightId, userIds)
  const nextDarkId = currentThemeId(darkId, userIds)
  let legacyId: string | null = null
  let renamed = lightId !== nextLightId || darkId !== nextDarkId
  lightId = nextLightId
  darkId = nextDarkId
  if (storedLegacyId !== null) {
    legacyId = currentThemeId(storedLegacyId, userIds)
    if (legacyId !== storedLegacyId) {
      renamed = true
    }
  }
  if (legacyId !== null) {
    const theme = findTheme(legacyId)
    const selection = legacySelection(legacyId, theme)
    mode = selection.mode
    lightId = selection.lightId
    darkId = selection.darkId
    persistSelection()
    recompute()
  } else if (renamed) {
    persistSelection()
  }
  stopWatch = watchThemesDir(themesDir, () => {
    rescan()
  })
  nativeTheme.on('updated', onNativeThemeUpdated)
}

export function stopThemes(): void {
  if (docsTimer) {
    clearTimeout(docsTimer)
    docsTimer = null
  }
  if (stopWatch) {
    stopWatch()
    stopWatch = null
  }
  nativeTheme.off('updated', onNativeThemeUpdated)
}
