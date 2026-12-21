import { describe, expect, it } from 'vitest'
import afterPack, { ELECTRON_FUSES, type VmpHookContext } from './vmp-sign.mjs'
import afterSign from './vmp-sign-win.mjs'

function makeContext(electronPlatformName: string): {
  context: VmpHookContext
  fuseCalls: Array<Record<string, unknown>>
} {
  const fuseCalls: Array<Record<string, unknown>> = []
  const context: VmpHookContext = {
    electronPlatformName,
    appOutDir: '/tmp/pola-out',
    packager: {
      appInfo: { productFilename: 'Pola' },
      addElectronFuses: async (_ctx, fuses) => {
        fuseCalls.push(fuses)
      }
    }
  }
  return { context, fuseCalls }
}

describe('VMP and Electron fuses packaging hooks', () => {
  it('uses the only fuse set that castLabs EVS agrees to sign', () => {
    expect(ELECTRON_FUSES).toEqual({ version: '1', 0: false, 1: true, 2: false, 3: false, 4: true, 5: true })
  })

  it('applies fuses and runs VMP in afterPack on macOS, and skips afterSign on macOS', async () => {
    const { context, fuseCalls } = makeContext('darwin')
    const execCalls: Array<{ cmd: string; args: string[] }> = []
    const options = {
      env: { EVS_ACCOUNT_NAME: 'user', EVS_PASSWD: 'secret' },
      hostPlatform: 'darwin',
      execImpl: (cmd: string, args: string[]) => execCalls.push({ cmd, args })
    }

    await afterPack(context, options)
    await afterSign(context, options)

    expect(fuseCalls).toEqual([ELECTRON_FUSES])
    expect(execCalls).toEqual([
      { cmd: 'python3', args: ['-m', 'castlabs_evs.vmp', '-n', 'sign-pkg', '/tmp/pola-out'] }
    ])
  })

  it('applies fuses in afterPack and defers VMP signing to afterSign on Windows', async () => {
    const { context, fuseCalls } = makeContext('win32')
    const execCalls: Array<{ cmd: string; args: string[] }> = []
    const options = {
      env: { EVS_ACCOUNT_NAME: 'user', EVS_PASSWD: 'secret' },
      hostPlatform: 'win32',
      execImpl: (cmd: string, args: string[]) => execCalls.push({ cmd, args })
    }

    await afterPack(context, options)
    expect(fuseCalls).toEqual([ELECTRON_FUSES])
    expect(execCalls).toEqual([])

    await afterSign(context, options)
    expect(execCalls).toEqual([
      { cmd: 'python', args: ['-m', 'castlabs_evs.vmp', '-n', 'sign-pkg', '/tmp/pola-out'] }
    ])
  })

  it('skips VMP gracefully when EVS credentials are missing and ignores linux', async () => {
    const logs: string[] = []
    const { context } = makeContext('win32')
    await afterSign(context, { env: {}, log: (msg) => logs.push(msg) })
    expect(logs.some((line) => line.includes('VMP signing skipped'))).toBe(true)

    const linux = makeContext('linux')
    await afterPack(linux.context, { env: { EVS_ACCOUNT_NAME: 'u', EVS_PASSWD: 'p' } })
    expect(linux.fuseCalls).toEqual([])
  })
})
