import fs from 'node:fs'
import path from 'node:path'
import { test, expect } from '@playwright/test'
import { cleanupUserData, invokeFromPage, launchApp, waitFor } from '../harness/app'
import { startServer } from '../harness/server'

async function siteSettingsEval(
  app: Awaited<ReturnType<typeof launchApp>>['app'],
  code: string
): Promise<unknown> {
  return app.evaluate(async (electronModule, payload) => {
    const contents = electronModule.webContents
      .getAllWebContents()
      .find((item) => item.getURL().includes('/sitesettings/index.html'))
    if (!contents || contents.isDestroyed()) {
      return null
    }
    return contents.executeJavaScript(payload)
  }, code)
}

test('permissions: site settings edits per-device permissions and persists them', async () => {
  const server = await startServer()
  const launched = await launchApp()
  try {
    const { page, view, app } = launched
    await invokeFromPage(page, 'tabs.create', { url: `${server.url}/page1` })
    await waitFor(async () => {
      const state = await view()
      const tabId = state.activeTabId
      return Boolean(tabId && state.tabs[tabId]?.runtime.loaded && state.tabs[tabId].record.url === `${server.url}/page1`)
    })
    const tabId = (await view()).activeTabId as string

    const opened = await invokeFromPage(page, 'siteSettings.open', { tabId })
    expect(opened).toEqual({ ok: true, result: true })
    await waitFor(async () => (await view()).siteSettings !== null)
    const initial = (await view()).siteSettings
    expect(initial?.site).toContain('127.0.0.1')
    expect(initial?.origin).toBe(new URL(server.url).origin)
    expect(initial?.privateProfile).toBe(false)
    const permissionsSection = initial?.sections.find((section) => section.id === 'permissions')
    expect(permissionsSection?.rows.map((row) => row.id)).toEqual([
      'camera',
      'microphone',
      'notifications',
      'geolocation',
      'clipboard-read',
      'display-capture'
    ])
    expect(permissionsSection?.rows.every((row) => row.value === 'ask')).toBe(true)

    await waitFor(async () => {
      const modal = await siteSettingsEval(
        app,
        "(() => { const modal = document.querySelector('.site-settings-modal'); return modal ? modal.textContent : '' })()"
      )
      return typeof modal === 'string' && modal.includes('Permissions')
    })

    await siteSettingsEval(
      app,
      "(() => { const select = document.querySelector('[data-section-id=permissions][data-row-id=camera] select'); if (!select) return; select.value = 'allow'; select.dispatchEvent(new Event('change', { bubbles: true })); })()"
    )
    await waitFor(async () => {
      const state = await view()
      const section = state.siteSettings?.sections.find((item) => item.id === 'permissions')
      const camera = section?.rows.find((row) => row.id === 'camera')
      return camera?.value === 'allow'
    })

    const profileId = initial?.profileId ?? ''
    const statePath = path.join(launched.userDataDir, 'state.json')
    await waitFor(() => {
      if (!fs.existsSync(statePath)) {
        return false
      }
      const raw = JSON.parse(fs.readFileSync(statePath, 'utf8')) as {
        slices: { permissions?: { v: number; data: { rules: Record<string, Record<string, Record<string, string>>> } } }
      }
      const slice = raw.slices.permissions
      if (!slice) {
        return false
      }
      return slice.v === 2 && slice.data.rules[profileId]?.[new URL(server.url).origin]?.camera === 'allow'
    }, 5000)

    await invokeFromPage(page, 'siteSettings.setOption', {
      sectionId: 'permissions',
      optionId: 'microphone',
      value: 'block'
    })
    await waitFor(async () => {
      const state = await view()
      const section = state.siteSettings?.sections.find((item) => item.id === 'permissions')
      const microphone = section?.rows.find((row) => row.id === 'microphone')
      return microphone?.value === 'block'
    })

    await invokeFromPage(page, 'siteSettings.setOption', {
      sectionId: 'permissions',
      optionId: 'camera',
      value: 'ask'
    })
    await waitFor(async () => {
      const state = await view()
      const section = state.siteSettings?.sections.find((item) => item.id === 'permissions')
      const camera = section?.rows.find((row) => row.id === 'camera')
      return camera?.value === 'ask'
    })

    await siteSettingsEval(app, "document.querySelector('.site-settings-modal .ui-icon-button').click()")
    await waitFor(async () => (await view()).siteSettings === null)

    const reopened = await invokeFromPage(page, 'siteSettings.open', { tabId })
    expect(reopened).toEqual({ ok: true, result: true })
    await waitFor(async () => {
      const state = await view()
      const section = state.siteSettings?.sections.find((item) => item.id === 'permissions')
      const microphone = section?.rows.find((row) => row.id === 'microphone')
      const camera = section?.rows.find((row) => row.id === 'camera')
      return microphone?.value === 'block' && camera?.value === 'ask'
    })
    await invokeFromPage(page, 'siteSettings.close', {})
    await waitFor(async () => (await view()).siteSettings === null)
  } finally {
    await launched.app.close()
    await cleanupUserData(launched.userDataDir)
    await server.close()
  }
})
