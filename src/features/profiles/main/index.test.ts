import { describe, expect, it, vi } from 'vitest'
import { ensureIdentityReady, getSession, isIdentityReady } from './index'

const electron = vi.hoisted(() => {
  const onBeforeSendHeaders = vi.fn()
  return {
    onBeforeSendHeaders,
    session: {
      fromPartition: () => ({
        setUserAgent: () => undefined,
        registerPreloadScript: () => undefined,
        webRequest: { onBeforeSendHeaders }
      })
    }
  }
})

vi.mock('electron', () => ({ app: {}, ipcMain: { on: () => undefined }, session: electron.session }))
vi.mock('@/shared/main/i18n', () => ({ t: (key: string) => key }))
vi.mock('@/shared/main/app-paths', () => ({ mainOutPath: () => 'identity.js' }))
vi.mock('./identity', () => ({ buildChromeIdentity: () => ({ userAgent: 'Chrome', metadata: {} }) }))
vi.mock('./identity-extension', () => ({ loadIdentityExtension: () => Promise.resolve({ rulesReady: true }) }))

describe('profile session', () => {
  it('never listens to request headers while the identity loads', async () => {
    getSession('work')
    expect(isIdentityReady('work')).toBe(false)
    await ensureIdentityReady('work')
    expect(isIdentityReady('work')).toBe(true)
    expect(electron.onBeforeSendHeaders).not.toHaveBeenCalled()
  })
})
