import { describe, expect, it } from 'vitest'
import afterPack, { type AfterPackContext } from './after-pack.mjs'
import afterSign from './after-sign.mjs'
import { signVmp, verifyVmp, type VmpOptions } from './vmp.mjs'

const CREDENTIALS = { EVS_ACCOUNT_NAME: 'account', EVS_PASSWD: 'secret' }

function recorder(env: Record<string, string | undefined>): { options: VmpOptions; steps: string[] } {
  const steps: string[] = []
  const options: VmpOptions = {
    env,
    hostPlatform: 'darwin',
    log: (message) => steps.push(message),
    execImpl: (python, args) => steps.push(`${python} ${args.join(' ')}`)
  }
  return { options, steps }
}

function context(electronPlatformName: string, steps: string[]): AfterPackContext {
  return {
    electronPlatformName,
    appOutDir: '/tmp/pola-out',
    packager: {
      appInfo: { productFilename: 'Pola' },
      addElectronFuses: async () => {
        steps.push('fuses')
      }
    }
  }
}

describe('VMP signing', () => {
  it('signs with the configured Python and never asks for input', () => {
    const calls: Array<{ python: string; noAsk: string | undefined }> = []
    const signed = signVmp('/tmp/pola-out', {
      env: { ...CREDENTIALS, EVS_PYTHON: '/venv/bin/python' },
      execImpl: (python, _args, options) => calls.push({ python, noAsk: options.env.EVS_NO_ASK })
    })
    expect(signed).toBe(true)
    expect(calls).toEqual([{ python: '/venv/bin/python', noAsk: '1' }])
  })

  it('skips signing with a message when a credential is missing', () => {
    for (const env of [{}, { EVS_ACCOUNT_NAME: 'account' }, { EVS_PASSWD: 'secret' }]) {
      const { options, steps } = recorder(env)
      expect(signVmp('/tmp/pola-out', options)).toBe(false)
      expect(steps).toEqual([expect.stringContaining('signing skipped')])
    }
  })

  it('verifies without credentials and fails when the tool fails', () => {
    const { options, steps } = recorder({})
    verifyVmp('/tmp/pola-out', options)
    expect(steps).toEqual(['python3 -m castlabs_evs.vmp -n verify-pkg /tmp/pola-out'])
    expect(() =>
      verifyVmp('/tmp/pola-out', {
        env: {},
        execImpl: () => {
          throw new Error('signature missing')
        }
      })
    ).toThrow('signature missing')
  })

  it('signs macOS after the fuses, before code signing', async () => {
    const { options, steps } = recorder(CREDENTIALS)
    await afterPack(context('darwin', steps), options)
    await afterSign(context('darwin', steps), options)
    expect(steps).toEqual(['fuses', 'python3 -m castlabs_evs.vmp -n sign-pkg /tmp/pola-out'])
  })

  it('signs Windows after code signing only', async () => {
    const { options, steps } = recorder(CREDENTIALS)
    await afterPack(context('win32', steps), options)
    expect(steps).toEqual(['fuses'])
    await afterSign(context('win32', steps), options)
    expect(steps).toEqual(['fuses', 'python3 -m castlabs_evs.vmp -n sign-pkg /tmp/pola-out'])
  })

  it('never signs Linux', async () => {
    const { options, steps } = recorder(CREDENTIALS)
    await afterPack(context('linux', steps), options)
    await afterSign(context('linux', steps), options)
    expect(steps).toEqual(['fuses'])
  })
})
