import path from 'node:path'

export const PROD_APP_NAME = 'Pola'
export const DEV_APP_NAME = 'Pola Dev'

export interface RuntimeIdentityInput {
  isPackaged: boolean
  appDataDir: string
  envUserData?: string
  webAuthnSelfCheck: boolean
  pid: number
  tempDir: string
}

export interface RuntimeIdentity {
  appName: string
  userDataDir: string | null
}

export function resolveRuntimeIdentity(input: RuntimeIdentityInput): RuntimeIdentity {
  const appName = input.isPackaged ? PROD_APP_NAME : DEV_APP_NAME
  if (input.webAuthnSelfCheck) {
    return {
      appName,
      userDataDir: path.join(input.tempDir, `pola-webauthn-check-${input.pid}`)
    }
  }
  const explicit = input.envUserData?.trim()
  if (explicit) {
    return {
      appName,
      userDataDir: path.resolve(explicit)
    }
  }
  if (!input.isPackaged) {
    return {
      appName,
      userDataDir: path.join(input.appDataDir, DEV_APP_NAME)
    }
  }
  return {
    appName,
    userDataDir: null
  }
}
