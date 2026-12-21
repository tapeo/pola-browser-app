import { createNsisInstaller, verifyAuthenticodeSignature, type AuthenticodeResult } from './nsis'
import type { UpdaterPlatformDriver } from './platform'

export interface Win32UpdaterDeps {
  verifyExecutable(filePath: string): Promise<AuthenticodeResult>
  executablePath(): string
}

function defaultDeps(): Win32UpdaterDeps {
  return {
    verifyExecutable: (filePath) => verifyAuthenticodeSignature(filePath),
    executablePath: () => process.execPath
  }
}

export function createWin32UpdaterDriver(
  deps: Win32UpdaterDeps = defaultDeps()
): UpdaterPlatformDriver {
  return {
    platform: 'win32',
    isSupported() {
      return true
    },
    async isSignedBuild() {
      const signature = await deps.verifyExecutable(deps.executablePath())
      return signature.valid
    },
    isInApplicationsFolder() {
      return true
    },
    stagingFileName(version: string) {
      return `pola-${version}-win-setup.exe`
    },
    createInstaller() {
      return createNsisInstaller()
    }
  }
}

export const win32UpdaterDriver: UpdaterPlatformDriver = createWin32UpdaterDriver()
