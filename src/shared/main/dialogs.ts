import { dialog } from 'electron'
import type {
  BrowserWindow,
  MessageBoxOptions,
  MessageBoxReturnValue,
  MessageBoxSyncOptions,
  OpenDialogOptions,
  OpenDialogReturnValue,
  SaveDialogOptions
} from 'electron'

export interface DialogCall {
  kind: 'message' | 'messageSync' | 'save'
  title: string
  message: string
  detail: string
  buttons: string[]
}

interface DialogStub {
  message?: number
  save?: string | null
  open?: string[] | null
}

let dialogStub: DialogStub | null = null
const dialogCalls: DialogCall[] = []

function e2eEnabled(): boolean {
  return process.env.POLA_E2E === '1'
}

function recordCall(call: DialogCall): void {
  if (!e2eEnabled()) {
    return
  }
  dialogCalls.push(call)
}

export function setDialogStub(stub: DialogStub | null): void {
  if (!e2eEnabled()) {
    return
  }
  dialogStub = stub
  dialogCalls.length = 0
}

export function getDialogCalls(): DialogCall[] {
  if (!e2eEnabled()) {
    return []
  }
  return [...dialogCalls]
}

export function showMessage(window: BrowserWindow | null, options: MessageBoxOptions): Promise<MessageBoxReturnValue> {
  recordCall({
    kind: 'message',
    title: options.title ?? '',
    message: options.message,
    detail: options.detail ?? '',
    buttons: options.buttons ?? []
  })
  if (dialogStub && typeof dialogStub.message === 'number') {
    return Promise.resolve({ response: dialogStub.message, checkboxChecked: false })
  }
  if (window && !window.isDestroyed()) {
    return dialog.showMessageBox(window, options)
  }
  return dialog.showMessageBox(options)
}

export function showMessageSync(window: BrowserWindow | null, options: MessageBoxSyncOptions): number {
  recordCall({
    kind: 'messageSync',
    title: options.title ?? '',
    message: options.message,
    detail: options.detail ?? '',
    buttons: options.buttons ?? []
  })
  if (dialogStub && typeof dialogStub.message === 'number') {
    return dialogStub.message
  }
  if (window && !window.isDestroyed()) {
    return dialog.showMessageBoxSync(window, options)
  }
  return dialog.showMessageBoxSync(options)
}

export function showSave(window: BrowserWindow | null, options: SaveDialogOptions): string | undefined {
  recordCall({
    kind: 'save',
    title: options.title ?? '',
    message: options.message ?? '',
    detail: options.defaultPath ?? '',
    buttons: options.buttonLabel ? [options.buttonLabel] : []
  })
  if (dialogStub && 'save' in dialogStub) {
    if (!dialogStub.save) {
      return undefined
    }
    return dialogStub.save
  }
  if (window && !window.isDestroyed()) {
    return dialog.showSaveDialogSync(window, options)
  }
  return dialog.showSaveDialogSync(options)
}

export function showOpen(window: BrowserWindow | null, options: OpenDialogOptions): Promise<OpenDialogReturnValue> {
  if (dialogStub && 'open' in dialogStub) {
    if (!dialogStub.open || dialogStub.open.length === 0) {
      return Promise.resolve({ canceled: true, filePaths: [] })
    }
    return Promise.resolve({ canceled: false, filePaths: [...dialogStub.open] })
  }
  if (window && !window.isDestroyed()) {
    return dialog.showOpenDialog(window, options)
  }
  return dialog.showOpenDialog(options)
}
