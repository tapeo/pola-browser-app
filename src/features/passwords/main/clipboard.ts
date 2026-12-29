import { clipboard } from 'electron'
import { shouldClearClipboard } from '../shared/clipboard'

export const CLIPBOARD_CLEAR_DELAY_MS = 60_000

let clearTimer: ReturnType<typeof setTimeout> | null = null
let copiedValue = ''

async function clearCopied(): Promise<void> {
  let current = ''
  try {
    current = await clipboard.readText()
  } catch {
    current = ''
  }
  if (shouldClearClipboard(copiedValue, current)) {
    clipboard.clear()
  }
  copiedValue = ''
}

export async function copySecret(text: string): Promise<void> {
  await clipboard.writeText(text)
  copiedValue = text
  if (clearTimer) {
    clearTimeout(clearTimer)
  }
  clearTimer = setTimeout(() => {
    clearTimer = null
    void clearCopied()
  }, CLIPBOARD_CLEAR_DELAY_MS)
  clearTimer.unref()
}
