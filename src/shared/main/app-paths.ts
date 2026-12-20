import path from 'node:path'
import { app } from 'electron'

export function mainOutPath(...parts: string[]): string {
  return path.join(app.getAppPath(), 'out', ...parts)
}
