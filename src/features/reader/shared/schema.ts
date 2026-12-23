import { z } from 'zod'
import type { ReaderPrefs } from './types'

export const READER_SIZE_STEPS = 6

export const readerPrefsSchema = z.object({
  theme: z.enum(['auto', 'light', 'sepia', 'dark']),
  font: z.enum(['serif', 'sans']),
  size: z
    .number()
    .int()
    .min(0)
    .max(READER_SIZE_STEPS - 1)
})

export const readerReportSchema = z.object({
  available: z.boolean(),
  open: z.boolean()
})

export function defaultReaderPrefs(): ReaderPrefs {
  return { theme: 'auto', font: 'serif', size: 2 }
}
