import fs from 'node:fs'
import path from 'node:path'
import { BrowserWindow, Menu, app, shell } from 'electron'
import { z } from 'zod'
import { platformCapabilities } from '@/shared/common/platform'
import { localizeCommandTitle, localizeText, mainLocale, t } from '@/shared/main/i18n'
import { writeFileAtomicSync } from '@/shared/main/fs-atomic'
import type { KeybindingCommandView, KeybindingError, KeybindingsView } from '@/shared/common/types'
import type { FeatureContext } from '@/shared/main/feature'
import {
  computeKeymap,
  parseOverridesFile,
  type EffectiveCommand,
  type EffectiveKeymap,
  type Overrides
} from '@/features/keybindings/shared/keymap'
import { isValidKeyString, normalizeInput, normalizeKeyString, toElectronAccelerator } from '@/features/keybindings/shared/keys'
import { resolveDefaultKeys } from '@/features/keybindings/shared/platform'
import { keybindingsPlatform, keybindingsProfile } from './platform'

const overridesSchema = z.record(z.string(), z.union([z.string(), z.array(z.string()), z.null()]))

let ctxRef: FeatureContext | null = null
let filePath = ''
let overrides: Overrides = {}
let fileErrors: KeybindingError[] = []
let keymap: EffectiveKeymap = { commands: [], keyToCommand: {}, errors: [] }
let capturing = false
let lastWrittenContent: string | null = null
let watching = false
let watcher: fs.FSWatcher | null = null
let pollTimer: ReturnType<typeof setInterval> | null = null
let reloadTimer: ReturnType<typeof setTimeout> | null = null
let browserScopeResolver: ((contents: Electron.WebContents) => boolean) | null = null
let contentsWindowIdResolver: ((contents: Electron.WebContents) => number | null) | null = null

export function setBrowserScopeResolver(resolver: (contents: Electron.WebContents) => boolean): void {
  browserScopeResolver = resolver
}

export function setContentsWindowIdResolver(resolver: (contents: Electron.WebContents) => number | null): void {
  contentsWindowIdResolver = resolver
}

function commandInputs() {
  if (!ctxRef) {
    return []
  }
  const bindable = ctxRef.commands.all().filter((def) => {
    if (def.category === 'Shortcuts') {
      return false
    }
    return def.schema.safeParse(undefined).success
  })
  return bindable.map((def, index) => {
    const defaultKeys = resolveDefaultKeys(def.id, def.defaultKeys, keybindingsPlatform)
    return {
      id: def.id,
      title: localizeCommandTitle(def.title),
      category: localizeText(def.category),
      defaultKeys,
      scope: def.scope ?? 'browser',
      order: index
    }
  })
}

function loadFromDisk(initial: boolean): void {
  fileErrors = []
  if (!fs.existsSync(filePath)) {
    overrides = {}
    return
  }
  try {
    const text = fs.readFileSync(filePath, 'utf8')
    if (initial) {
      lastWrittenContent = text
    }
    if (!text.trim()) {
      overrides = {}
      return
    }
    const parsed = JSON.parse(text) as unknown
    const result = parseOverridesFile(parsed, keybindingsPlatform, mainLocale())
    overrides = result.overrides
    fileErrors = result.errors
    lastWrittenContent = text
  } catch {
    overrides = {}
    fileErrors = [{ commandId: null, key: null, message: t('keybindings.json is not valid JSON, using the default shortcuts') }]
  }
}

function serializeOverrides(): string {
  const output: Record<string, string | string[] | null> = {}
  for (const commandId of Object.keys(overrides).sort()) {
    const value = overrides[commandId]
    if (value === null) {
      output[commandId] = null
      continue
    }
    if (Array.isArray(value)) {
      if (value.length === 1) {
        output[commandId] = value[0]
      } else {
        output[commandId] = value
      }
      continue
    }
    output[commandId] = value
  }
  return `${JSON.stringify(output, null, 2)}\n`
}

function writeOverrides(): void {
  const content = serializeOverrides()
  lastWrittenContent = content
  fs.mkdirSync(path.dirname(filePath), { recursive: true })
  writeFileAtomicSync(filePath, content)
}

function rebuild(): void {
  const inputs = commandInputs()
  keymap = computeKeymap(inputs, overrides, keybindingsPlatform, mainLocale())
  rebuildMenu()
  ctxRef?.ui.notify()
}

function normalizeNewKeys(value: string | string[] | null): string[] | null | undefined {
  if (value === null) {
    return null
  }
  const list = Array.isArray(value) ? value : [value]
  const result: string[] = []
  for (const item of list) {
    const normalized = normalizeKeyString(item)
    if (!normalized || !isValidKeyString(normalized, keybindingsPlatform)) {
      return undefined
    }
    if (!result.includes(normalized)) {
      result.push(normalized)
    }
  }
  return result
}

function effectiveKeysFor(commandId: string): string[] {
  const findIn = (map: EffectiveKeymap) => map.commands.find((command) => command.id === commandId)?.keys ?? []
  if (overrides[commandId] !== undefined) {
    const current = findIn(keymap)
    if (current.length > 0 || overrides[commandId] === null) {
      return current
    }
  }
  const def = ctxRef?.commands.get(commandId)
  if (!def) {
    return []
  }
  const defaults = resolveDefaultKeys(def.id, def.defaultKeys, keybindingsPlatform)
  const normalized: string[] = []
  for (const item of defaults) {
    const key = normalizeKeyString(item)
    if (key) {
      normalized.push(key)
    }
  }
  return normalized
}

function setKeys(commandId: string, value: string | string[] | null, stealFrom?: string[]): boolean {
  const def = ctxRef?.commands.get(commandId)
  if (!def) {
    throw new Error(t('Unknown command'))
  }
  const normalized = normalizeNewKeys(value)
  if (normalized === undefined) {
    throw new Error(t('Invalid or reserved key'))
  }
  const newKey = normalized && normalized.length === 1 ? normalized[0] : null
  if (stealFrom && newKey) {
    for (const otherId of stealFrom) {
      if (otherId === commandId) {
        continue
      }
      const otherDef = ctxRef?.commands.get(otherId)
      if (!otherDef) {
        continue
      }
      const remaining = effectiveKeysFor(otherId).filter((key) => key !== newKey)
      const otherDefaults = resolveDefaultKeys(otherDef.id, otherDef.defaultKeys, keybindingsPlatform)
      const otherDefaultsNormalized = otherDefaults
        .map((item) => normalizeKeyString(item))
        .filter((item): item is string => item !== null)
      if (remaining.length === 0) {
        overrides[otherId] = null
      } else if (remaining.length === otherDefaultsNormalized.length && remaining.every((key, index) => key === otherDefaultsNormalized[index])) {
        delete overrides[otherId]
      } else {
        overrides[otherId] = remaining
      }
    }
  }
  if (normalized === null) {
    overrides[commandId] = null
  } else if (normalized) {
    overrides[commandId] = normalized
  }
  writeOverrides()
  rebuild()
  return true
}

function resetKeys(commandId: string): boolean {
  delete overrides[commandId]
  writeOverrides()
  rebuild()
  return true
}

function resetAllKeys(): boolean {
  overrides = {}
  writeOverrides()
  fileErrors = []
  rebuild()
  return true
}

function openKeybindingsFile(): boolean {
  if (!fs.existsSync(filePath)) {
    writeOverrides()
  }
  void shell.openPath(filePath)
  return true
}

function buildCommandItem(command: EffectiveCommand, labelOverride?: string): Electron.MenuItemConstructorOptions {
  const accelerator = command.keys.length > 0 ? toElectronAccelerator(command.keys[0], keybindingsPlatform) : null
  const item: Electron.MenuItemConstructorOptions = {
    label: labelOverride ?? localizeCommandTitle(command.title),
    registerAccelerator: false,
    click: (_menuItem, browserWindow) => {
      const windowId = browserWindow && !browserWindow.isDestroyed() ? browserWindow.id : undefined
      void ctxRef?.commands.execute(command.id, undefined, { source: 'menu', windowId })
    }
  }
  if (accelerator) {
    item.accelerator = accelerator
  }
  return item
}

function rebuildMenu(): void {
  if (!platformCapabilities(keybindingsPlatform).hasGlobalMenuBar) {
    try {
      Menu.setApplicationMenu(null)
    } catch {
      return
    }
    return
  }
  const buildTemplate = (withAccelerators: boolean): Electron.Menu => {
    const makeItem = (commandId: string, labelOverride?: string): Electron.MenuItemConstructorOptions => {
      const command = keymap.commands.find((item) => item.id === commandId)
      if (!command) {
        return { label: labelOverride ?? commandId, enabled: false }
      }
      const item = buildCommandItem(command, labelOverride)
      if (!withAccelerators) {
        delete item.accelerator
      }
      return item
    }
    const findCommands = (category: string, ids: string[]): Electron.MenuItemConstructorOptions[] => {
      return ids
        .map((id) => keymap.commands.find((command) => command.id === id && command.category === localizeText(category)))
        .filter((command): command is EffectiveCommand => command !== undefined)
        .map((command) => makeItem(command.id))
    }
    const appName = app.getName()
    const template: Electron.MenuItemConstructorOptions[] = [
      {
        label: appName,
        submenu: [
          { role: 'about', label: t('About {app}', { app: appName }) },
          makeItem('updater.check', t('Check for Updates…')),
          { type: 'separator' },
          makeItem('onboarding.open'),
          makeItem('shell.openSettings'),
          { type: 'separator' },
          { role: 'hide', label: t('Hide {app}', { app: appName }) },
          { role: 'hideOthers', label: t('Hide others') },
          { role: 'unhide', label: t('Show all') },
          { type: 'separator' },
          { role: 'quit', label: t('Quit {app}', { app: appName }) }
        ]
      },
      {
        label: t('File'),
        submenu: [
          makeItem('window.new'),
          makeItem('tabs.new'),
          makeItem('private.newTab'),
          makeItem('window.close'),
          makeItem('tabs.closeOrUnload'),
          makeItem('tabs.reopenClosed'),
          { type: 'separator' },
          makeItem('tabs.pinToggle'),
          { type: 'separator' },
          makeItem('navigation.focusUrl')
        ]
      },
      {
        label: t('Edit'),
        submenu: [
          { role: 'undo', label: t('Undo') },
          { role: 'redo', label: t('Redo') },
          { type: 'separator' },
          { role: 'cut', label: t('Cut') },
          { role: 'copy', label: t('Copy') },
          makeItem('navigation.copyUrl'),
          { role: 'paste', label: t('Paste') },
          { role: 'selectAll', label: t('Select all') },
          { type: 'separator' },
          ...findCommands('Find', ['find.open', 'find.next', 'find.prev']),
          makeItem('passwords.search', t('Search passwords…'))
        ]
      },
      {
        label: t('View'),
        submenu: [
          ...findCommands('Navigation', ['tabs.reload', 'tabs.hardReload']),
          { type: 'separator' },
          ...findCommands('Navigation', ['tabs.zoomIn', 'tabs.zoomOut', 'tabs.zoomReset']),
          { type: 'separator' },
          makeItem('reader.toggle'),
          makeItem('shell.toggleSidebar'),
          makeItem('shell.toggleTabLayout'),
          makeItem('sidePanel.toggle'),
          makeItem('media.pip'),
          makeItem('downloads.togglePanel'),
          { type: 'separator' },
          {
            label: t('Toggle custom theme CSS'),
            click: (_menuItem, browserWindow) => {
              const windowId = browserWindow && !browserWindow.isDestroyed() ? browserWindow.id : undefined
              void ctxRef?.commands.execute('themes.toggleCustomCss', undefined, { source: 'menu', windowId })
            }
          },
          { type: 'separator' },
          makeItem('tabs.devtools'),
          { type: 'separator' },
          { role: 'togglefullscreen', label: t('Full screen') }
        ]
      },
      {
        label: t('Tab'),
        submenu: [
          makeItem('tabs.pinToggle'),
          makeItem('tabs.switchRecent'),
          makeItem('tabs.next'),
          makeItem('tabs.prev'),
          { type: 'separator' },
          {
            label: t('Go to tab'),
            submenu: Array.from({ length: 9 }, (_item, index) => {
              const number = index + 1
              return makeItem(`tabs.activate${number}`, number === 9 ? t('Last tab') : t('Tab {n}', { n: number }))
            })
          }
        ]
      },
      {
        label: t('Spaces'),
        submenu: [
          {
            label: t('Go to space'),
            submenu: Array.from({ length: 9 }, (_item, index) => {
              const number = index + 1
              return makeItem(`spaces.activate${number}`, t('Space {n}', { n: number }))
            })
          }
        ]
      },
      {
        label: t('Window'),
        ...(keybindingsPlatform === 'darwin'
          ? { role: 'windowMenu' as const }
          : {
              submenu: [
                makeItem('window.new'),
                makeItem('window.close'),
                { type: 'separator' },
                makeItem('downloads.togglePanel'),
                { type: 'separator' },
                { role: 'minimize', label: t('Minimize') },
                { role: 'zoom', label: t('Zoom') },
                { type: 'separator' },
                { role: 'front', label: t('Bring all to front') }
              ]
            })
      }
    ]
    try {
      return Menu.buildFromTemplate(template)
    } catch {
      if (withAccelerators) {
        return buildTemplate(false)
      }
      return Menu.buildFromTemplate([])
    }
  }
  try {
    Menu.setApplicationMenu(buildTemplate(true))
  } catch {
    try {
      Menu.setApplicationMenu(buildTemplate(false))
    } catch {
      return
    }
  }
}

function isBrowserContents(contents: Electron.WebContents): boolean {
  if (!browserScopeResolver) {
    return false
  }
  return browserScopeResolver(contents)
}

function onBeforeInput(contents: Electron.WebContents, event: Electron.Event, input: Electron.Input): void {
  if (input.type !== 'keyDown') {
    return
  }
  const normalized = normalizeInput(
    {
      key: input.key,
      code: input.code,
      control: input.control,
      alt: input.alt,
      shift: input.shift,
      meta: input.meta,
      altGraph: input.modifiers?.includes('altgraph')
    },
    keybindingsPlatform
  )
  if (!normalized) {
    return
  }
  if (capturing) {
    return
  }
  let browser: boolean | null = null
  const isBrowser = (): boolean => {
    if (browser === null) {
      browser = isBrowserContents(contents)
    }
    return browser
  }
  const commandId = keymap.keyToCommand[normalized]
  if (commandId) {
    const command = keymap.commands.find((item) => item.id === commandId)
    if (command && (command.scope === 'any' || isBrowser())) {
      event.preventDefault()
      if (input.isAutoRepeat && commandId !== 'tabs.next' && commandId !== 'tabs.prev' && !commandId.startsWith('tabs.zoom')) {
        return
      }
      const windowId = contentsWindowIdResolver?.(contents) ?? undefined
      void ctxRef?.commands.execute(commandId, undefined, { source: 'keybinding', windowId })
      return
    }
  }
  if (normalized === keybindingsProfile.closeWindowKey && !isBrowser()) {
    event.preventDefault()
    const window = BrowserWindow.fromWebContents(contents)
    if (window && !window.isDestroyed()) {
      window.close()
    }
  }
}

export function buildKeybindingsView(): KeybindingsView {
  const commands: KeybindingCommandView[] = keymap.commands.map((command) => ({
    id: command.id,
    title: localizeCommandTitle(command.title),
    category: localizeText(command.category),
    keys: command.keys,
    defaultKeys: command.defaultKeys,
    overridden: command.overridden,
    disabled: command.disabled,
    conflicts: command.conflicts
  }))
  const errors: KeybindingError[] = [...fileErrors, ...keymap.errors.filter((error) => !fileErrors.some((item) => item.message === error.message && item.commandId === error.commandId))]
  return {
    commands,
    errors,
    capturing,
    filePath
  }
}

export function registerKeybindings(ctx: FeatureContext): void {
  ctxRef = ctx
  filePath = path.join(app.getPath('userData'), 'keybindings.json')
  ctx.view.register(() => ({ keybindings: buildKeybindingsView() }))

  ctx.commands.register({
    id: 'keybindings.set',
    title: 'Set shortcut',
    category: 'Shortcuts',
    scope: 'any',
    schema: z.object({
      commandId: z.string(),
      keys: z.union([z.string(), z.array(z.string()), z.null()]),
      stealFrom: z.array(z.string()).optional()
    }),
    run: (args) => setKeys(args.commandId, args.keys, args.stealFrom)
  })
  ctx.commands.register({
    id: 'keybindings.reset',
    title: 'Reset shortcut',
    category: 'Shortcuts',
    scope: 'any',
    schema: z.object({ commandId: z.string() }),
    run: (args) => resetKeys(args.commandId)
  })
  ctx.commands.register({
    id: 'keybindings.resetAll',
    title: 'Reset all shortcuts',
    category: 'Shortcuts',
    scope: 'any',
    schema: z.undefined(),
    run: () => resetAllKeys()
  })
  ctx.commands.register({
    id: 'keybindings.setCapture',
    title: 'Record shortcut',
    category: 'Shortcuts',
    scope: 'any',
    schema: z.object({ active: z.boolean() }),
    run: (args) => {
      capturing = args.active
      ctx.ui.notify()
      return true
    }
  })
  ctx.commands.register({
    id: 'keybindings.openFile',
    title: 'Open keybindings.json',
    category: 'Shortcuts',
    scope: 'any',
    schema: z.undefined(),
    run: () => openKeybindingsFile()
  })
}

export function startKeybindings(): void {
  loadFromDisk(true)
  if (overridesSchema && filePath) {
    // schema is used only for typing validation of stored file shape
  }
  const inputs = commandInputs()
  keymap = computeKeymap(inputs, overrides, keybindingsPlatform, mainLocale())
  app.on('web-contents-created', (_event, contents) => {
    contents.on('before-input-event', (event, input) => {
      onBeforeInput(contents, event, input)
    })
  })
  ctxRef?.events.on('locale.updated', () => {
    rebuild()
  })
  setImmediate(() => {
    if (!ctxRef) {
      return
    }
    rebuildMenu()
    initKeybindingsWatch(ctxRef)
  })
}

function initKeybindingsWatch(ctx: FeatureContext): void {
  if (!filePath) {
    return
  }
  const checkFile = () => {
    if (!watching || !fs.existsSync(filePath)) {
      return
    }
    try {
      const text = fs.readFileSync(filePath, 'utf8')
      if (text === lastWrittenContent) {
        return
      }
      loadFromDisk(false)
      rebuild()
    } catch {
      // ignore transient read errors
    }
  }
  const scheduleCheck = () => {
    if (reloadTimer) {
      clearTimeout(reloadTimer)
    }
    reloadTimer = setTimeout(() => {
      reloadTimer = null
      checkFile()
    }, 200)
  }
  const startPolling = () => {
    if (pollTimer) {
      return
    }
    pollTimer = setInterval(checkFile, 2000)
  }
  const startWatching = () => {
    if (watching) {
      return
    }
    watching = true
    const fileName = path.basename(filePath)
    try {
      watcher = fs.watch(path.dirname(filePath), (_eventType, changed) => {
        if (changed && changed.toString() !== fileName) {
          return
        }
        scheduleCheck()
      })
      watcher.on('error', () => {
        if (watcher) {
          watcher.close()
          watcher = null
        }
        startPolling()
      })
    } catch {
      startPolling()
    }
  }
  fs.mkdirSync(path.dirname(filePath), { recursive: true })
  if (!fs.existsSync(filePath)) {
    writeOverrides()
  }
  startWatching()
  ctx.ui.notify()
}

export function stopKeybindings(): void {
  if (!watching) {
    return
  }
  watching = false
  if (watcher) {
    watcher.close()
    watcher = null
  }
  if (pollTimer) {
    clearInterval(pollTimer)
    pollTimer = null
  }
  if (reloadTimer) {
    clearTimeout(reloadTimer)
    reloadTimer = null
  }
}

