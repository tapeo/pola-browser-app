import path from 'node:path'
import { execFile } from 'node:child_process'
import { app } from 'electron'
import type { UpdaterPlatformDriver } from './platform'

function bundlePathForExecutable(): string {
  return path.resolve(process.execPath, '..', '..', '..')
}

function isDeveloperIdSigned(bundlePath: string): Promise<boolean> {
  return new Promise((resolve) => {
    execFile('codesign', ['-dv', '--verbose=2', bundlePath], { timeout: 5000 }, (error, stdout, stderr) => {
      if (error) {
        resolve(false)
        return
      }
      resolve(`${stdout}\n${stderr}`.includes('Developer ID Application'))
    })
  })
}

export const darwinUpdaterDriver: UpdaterPlatformDriver = {
  isSupported() {
    return true
  },
  isSignedBuild() {
    return isDeveloperIdSigned(bundlePathForExecutable())
  },
  isInApplicationsFolder() {
    if (typeof app.isInApplicationsFolder !== 'function') {
      return true
    }
    return app.isInApplicationsFolder()
  }
}
