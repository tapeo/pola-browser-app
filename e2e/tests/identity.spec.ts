import http from 'node:http'
import type { AddressInfo } from 'node:net'
import { test, expect } from '@playwright/test'
import { cleanupUserData, execInTab, invokeFromPage, launchApp, waitFor } from '../harness/app'

test('profiles: browser identity matches Chrome in headers and JavaScript', async () => {
  const expectedPlatform = process.platform === 'darwin' ? 'macOS' : process.platform === 'win32' ? 'Windows' : 'Linux'
  const expectedArch = process.arch === 'arm64' || process.arch === 'arm' ? 'arm' : 'x86'
  const expectedBitness = process.arch === 'ia32' ? '32' : '64'
  const received: http.IncomingHttpHeaders[] = []
  const server = http.createServer((req, res) => {
    received.push(req.headers)
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' })
    res.end('<!doctype html><html><head><title>Identity</title></head><body><iframe id="frame" src="/frame"></iframe></body></html>')
  })
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()))
  const port = (server.address() as AddressInfo).port
  const launched = await launchApp()
  try {
    const { page, view, app } = launched
    await invokeFromPage(page, 'tabs.create', { url: `http://127.0.0.1:${port}/` })
    await waitFor(async () => {
      const current = await view()
      const id = current.activeTabId
      return Boolean(id && current.tabs[id].runtime.loaded)
    })
    const tabId = (await view()).activeTabId as string
    const result = (await execInTab(
      app,
      tabId,
      `(async () => {
        const data = navigator.userAgentData
        const high = data ? await data.getHighEntropyValues(['architecture', 'bitness', 'fullVersionList', 'formFactors', 'model', 'platformVersion', 'wow64']) : null
        return {
          userAgent: navigator.userAgent,
          brands: data ? data.brands : null,
          mobile: data ? data.mobile : null,
          platform: data ? data.platform : null,
          chromeKeys: window.chrome ? Object.getOwnPropertyNames(window.chrome) : null,
          chromeLoadTimes: typeof window.chrome?.loadTimes,
          chromeCsi: typeof window.chrome?.csi,
          high
        }
      })()`
    )) as {
      userAgent: string
      brands: { brand: string; version: string }[] | null
      mobile: boolean | null
      platform: string | null
      chromeKeys: string[] | null
      chromeLoadTimes: string
      chromeCsi: string
      high: Record<string, unknown> | null
    }
    expect(result.userAgent).toContain('Chrome/')
    expect(result.userAgent).not.toContain('Electron/')
    expect(result.brands?.map((entry) => entry.brand)).toContain('Google Chrome')
    expect(result.brands?.map((entry) => entry.brand)).not.toContain('Electron')
    expect(result.platform).toBe(expectedPlatform)
    expect(result.mobile).toBe(false)
    expect(result.chromeKeys).toContain('loadTimes')
    expect(result.chromeKeys).toContain('csi')
    expect(result.chromeKeys).toContain('app')
    expect(result.chromeLoadTimes).toBe('function')
    expect(result.chromeCsi).toBe('function')
    expect(result.high?.architecture).toBe(expectedArch)
    expect(result.high?.bitness).toBe(expectedBitness)
    expect(result.high?.formFactors).toEqual(['Desktop'])
    const fullVersionList = result.high?.fullVersionList as { brand: string }[]
    expect(fullVersionList.map((entry) => entry.brand)).toContain('Google Chrome')

    await waitFor(async () => received.length >= 2)

    const documentHeaders = received.find((headers) => headers['sec-fetch-dest'] === 'document')
    expect(documentHeaders).toBeDefined()
    expect(documentHeaders?.['sec-ch-ua']).toContain('Google Chrome')
    expect(documentHeaders?.['sec-ch-ua']).not.toContain('Electron')
    expect(documentHeaders?.['sec-ch-ua-platform']).toBe(`"${expectedPlatform}"`)
  } finally {
    await launched.app.close()
    await cleanupUserData(launched.userDataDir)
    await new Promise<void>((resolve) => server.close(() => resolve()))
  }
})
