import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { app } from 'electron'
import type { DefaultBrowserDriver } from './platform'

export const LINUX_DESKTOP_FILE = 'com.polabrowser.pola.desktop'

const MIME_TYPES = ['text/html', 'x-scheme-handler/http', 'x-scheme-handler/https']

interface CommandResult {
  ok: boolean
  stdout: string
}

export interface LinuxDefaultBrowserDeps {
  run(command: string, args: string[]): Promise<CommandResult>
  setProtocolClient(scheme: 'http' | 'https'): boolean
  isDefaultProtocolClient(scheme: 'http' | 'https'): boolean
}

const execFileAsync = promisify(execFile)

async function runCommand(command: string, args: string[]): Promise<CommandResult> {
  try {
    const { stdout } = await execFileAsync(command, args, { encoding: 'utf8' })
    return { ok: true, stdout }
  } catch {
    return { ok: false, stdout: '' }
  }
}

function defaultDeps(): LinuxDefaultBrowserDeps {
  return {
    run: runCommand,
    setProtocolClient: (scheme) => app.setAsDefaultProtocolClient(scheme),
    isDefaultProtocolClient: (scheme) => app.isDefaultProtocolClient(scheme)
  }
}

export function desktopFileFromXdgOutput(stdout: string): string | null {
  const value = stdout.trim()
  if (!value) {
    return null
  }
  const parts = value.split('/')
  return parts[parts.length - 1] || null
}

export function createLinuxDefaultBrowserDriver(
  deps: LinuxDefaultBrowserDeps = defaultDeps()
): DefaultBrowserDriver {
  let protocolsSet = (): boolean => {
    try {
      return deps.isDefaultProtocolClient('http') && deps.isDefaultProtocolClient('https')
    } catch {
      return false
    }
  }

  return {
    isInApplicationsFolder() {
      return true
    },
    async isDefaultBrowser() {
      const current = await deps.run('xdg-settings', ['get', 'default-web-browser'])
      if (current.ok && desktopFileFromXdgOutput(current.stdout) === LINUX_DESKTOP_FILE) {
        return true
      }
      return protocolsSet()
    },
    async setAsDefaultProtocols() {
      let protocols = false
      try {
        protocols = deps.setProtocolClient('http') && deps.setProtocolClient('https')
      } catch {
        protocols = false
      }
      const web = await deps.run('xdg-settings', ['set', 'default-web-browser', LINUX_DESKTOP_FILE])
      let mimes = true
      for (const mime of MIME_TYPES) {
        const result = await deps.run('xdg-mime', ['default', LINUX_DESKTOP_FILE, mime])
        if (!result.ok) {
          mimes = false
        }
      }
      return (web.ok && mimes) || protocols || mimes
    }
  }
}

export const linuxDefaultBrowserDriver: DefaultBrowserDriver = createLinuxDefaultBrowserDriver()
