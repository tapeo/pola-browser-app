import fs from 'node:fs'
import path from 'node:path'

export type WidevineState = 'ready' | 'installing' | 'restart' | 'unavailable'

export interface WidevineComponents {
  readonly WIDEVINE_CDM_ID: string
  whenReady(required?: string[]): Promise<unknown>
}

export interface WidevineOptions {
  components: WidevineComponents | null
  platform: NodeJS.Platform
  execPath: string
  userDataDir: string
  log: (message: string) => void
}

export interface Widevine {
  state(): WidevineState
  whenSettled(): Promise<void>
}

export function vmpSignaturePath(platform: NodeJS.Platform, execPath: string): string | null {
  if (platform === 'darwin') {
    return path.join(
      path.dirname(execPath),
      '..',
      'Frameworks',
      'Electron Framework.framework',
      'Versions',
      'A',
      'Resources',
      'Electron Framework.sig'
    )
  }
  if (platform === 'win32') {
    return `${execPath}.sig`
  }
  return null
}

function isVmpSigned(platform: NodeJS.Platform, execPath: string): boolean {
  const signature = vmpSignaturePath(platform, execPath)
  return signature === null || fs.existsSync(signature)
}

function hasInstalledCdm(userDataDir: string): boolean {
  try {
    return fs.readdirSync(path.join(userDataDir, 'WidevineCdm')).some((name) => /^\d+\./.test(name))
  } catch {
    return false
  }
}

export function createWidevine({ components, platform, execPath, userDataDir, log }: WidevineOptions): Widevine {
  let state: WidevineState = 'unavailable'
  let settled = Promise.resolve()

  if (components && isVmpSigned(platform, execPath)) {
    const needsRestart = platform === 'linux' && !hasInstalledCdm(userDataDir)
    state = 'installing'
    settled = components.whenReady([components.WIDEVINE_CDM_ID]).then(
      () => {
        state = 'ready'
        if (needsRestart) {
          state = 'restart'
        }
      },
      (error: unknown) => {
        state = 'unavailable'
        log(`Widevine is not available: ${String(error)}`)
      }
    )
  }

  return {
    state: () => state,
    whenSettled: () => settled
  }
}
