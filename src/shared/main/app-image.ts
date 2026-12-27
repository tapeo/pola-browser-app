import { spawn } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { app } from 'electron'

const REOPEN_AFTER_EXIT = 'while kill -0 "$1" 2>/dev/null; do sleep 0.2; done; shift; exec "$@"'

export interface AppImage {
  file: string
  contentsDir: string
}

export function runningAppImage(
  execPath: string = process.execPath,
  file: string | undefined = process.env.APPIMAGE
): AppImage | null {
  const contentsDir = path.dirname(execPath)
  if (!file || !fs.existsSync(path.join(contentsDir, 'AppRun'))) {
    return null
  }
  return { file, contentsDir }
}

export function reopenArgs(pid: number, file: string, args: string[]): string[] {
  return ['-c', REOPEN_AFTER_EXIT, 'pola', String(pid), file, ...args]
}

export function restartApp(): void {
  const appImage = runningAppImage()
  if (appImage) {
    const args = reopenArgs(process.pid, appImage.file, process.argv.slice(1))
    spawn('/bin/sh', args, { detached: true, stdio: 'ignore' }).unref()
  } else {
    app.relaunch()
  }
  app.exit(0)
}
