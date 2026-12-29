import type { ContextMenuParams, WebContents } from 'electron'
import { t } from '@/shared/main/i18n'
import type { Rect } from '@/shared/common/types'
import { suggestEntries } from '../shared/match'
import type { PasswordContextMessage, PasswordFieldKind } from '../shared/types'
import { generatePassword } from './generator'
import { closeMenu, sendSession, syncOverlay } from './overlay-sync'
import { openPanelFromField } from './panel'
import { ensureVault, isActive, notify, runtime, type MenuItem } from './runtime'
import { frameContextFor, sameFrame } from './sites'

export function handleContextMessage(
  contents: WebContents,
  frame: Electron.WebFrameMain | null,
  message: PasswordContextMessage
): void {
  if (!runtime.ctx || !frame) {
    return
  }
  try {
    if (frame.isDestroyed()) {
      return
    }
  } catch {
    return
  }
  runtime.contextTargets.set(contents.id, {
    frame,
    frameUrl: frame.url,
    kind: message.kind,
    rect: message.rect
  })
}

export function pageContextMenuItems(
  contents: WebContents,
  params: ContextMenuParams
): Electron.MenuItemConstructorOptions[] {
  const context = runtime.ctx
  if (!context || !isActive() || !params.isEditable) {
    return []
  }
  let frame: Electron.WebFrameMain | null = params.frame
  if (!frame) {
    try {
      frame = contents.mainFrame
    } catch {
      frame = null
    }
  }
  const frameCtx = frameContextFor(contents, frame, context)
  if (!frameCtx) {
    return []
  }
  const targetFrame = frameCtx.frame
  return [
    {
      label: t('Insert password…'),
      click: () => {
        void openContextMenu(contents, targetFrame, params)
      }
    }
  ]
}

async function openContextMenu(
  contents: WebContents,
  frame: Electron.WebFrameMain,
  params: ContextMenuParams
): Promise<void> {
  const context = runtime.ctx
  if (!context || !isActive()) {
    return
  }
  const frameCtx = frameContextFor(contents, frame, context)
  if (!frameCtx) {
    return
  }
  const token = ++runtime.fieldSeq
  const current = await ensureVault()
  if (token !== runtime.fieldSeq || !current || current.isCorrupted) {
    return
  }
  const target = runtime.contextTargets.get(contents.id)
  let kind: PasswordFieldKind = 'password'
  let rect: Rect = { x: params.x, y: params.y, width: 1, height: 1 }
  if (target && sameFrame(target.frame, frame)) {
    if (target.kind !== 'none') {
      kind = target.kind
    }
    if (target.rect) {
      rect = target.rect
    }
  }
  const page = frameCtx.page
  let items: MenuItem[] = []
  if (kind === 'new-password') {
    items = [{ kind: 'generate', password: generatePassword() }]
  } else {
    const suggested = suggestEntries(current.entries(), page.pageUrl)
    items = suggested.map((entry) => ({ kind: 'entry' as const, entry }))
  }
  if (items.length === 0) {
    let hasPasswordField = kind === 'password'
    const fields = runtime.fieldsInfo.get(contents.id)
    if (fields && fields.hasPasswordField) {
      hasPasswordField = true
    }
    await openPanelFromField({
      contents,
      frame,
      page,
      kind,
      rect,
      hasPasswordField,
      usernameValue: ''
    })
    return
  }
  closeMenu(false)
  runtime.activeMenu = {
    contents,
    contentsId: contents.id,
    frame,
    page,
    rect,
    kind,
    hasPasswordField: true,
    usernameValue: '',
    items,
    selected: 0
  }
  sendSession(frame, true)
  syncOverlay()
  notify()
}
