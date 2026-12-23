import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { DEV_APP_NAME, PROD_APP_NAME, resolveRuntimeIdentity } from './runtime-paths'

const base = {
  appDataDir: '/app-data',
  pid: 4242,
  tempDir: '/tmp'
}

describe('resolveRuntimeIdentity', () => {
  it('keeps the packaged defaults without an override', () => {
    const identity = resolveRuntimeIdentity({
      ...base,
      isPackaged: true,
      webAuthnSelfCheck: false
    })
    expect(identity).toEqual({ appName: PROD_APP_NAME, userDataDir: null })
  })

  it('isolates unpackaged development in a separate user data directory', () => {
    const identity = resolveRuntimeIdentity({
      ...base,
      isPackaged: false,
      webAuthnSelfCheck: false
    })
    expect(identity).toEqual({
      appName: DEV_APP_NAME,
      userDataDir: path.join('/app-data', DEV_APP_NAME)
    })
  })

  it('prefers POLA_USER_DATA when set, trimming and resolving it', () => {
    const identity = resolveRuntimeIdentity({
      ...base,
      isPackaged: false,
      envUserData: '  relative/profile  ',
      webAuthnSelfCheck: false
    })
    expect(identity).toEqual({
      appName: DEV_APP_NAME,
      userDataDir: path.resolve('relative/profile')
    })
    const packaged = resolveRuntimeIdentity({
      ...base,
      isPackaged: true,
      envUserData: '/custom/data',
      webAuthnSelfCheck: false
    })
    expect(packaged).toEqual({ appName: PROD_APP_NAME, userDataDir: path.resolve('/custom/data') })
  })

  it('uses a dedicated temp directory for the webauthn self-check', () => {
    const identity = resolveRuntimeIdentity({
      ...base,
      isPackaged: true,
      envUserData: '/custom/data',
      webAuthnSelfCheck: true
    })
    expect(identity).toEqual({
      appName: PROD_APP_NAME,
      userDataDir: path.join('/tmp', 'pola-webauthn-check-4242')
    })
  })
})
