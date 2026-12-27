import { generateKeyPairSync, sign } from 'node:crypto'
import { test, expect } from '@playwright/test'
import { cleanupUserData, invokeFromPage, launchApp, waitFor, waitForWindow } from '../harness/app'

const FEED_URL = 'https://updates.example.test/v1/mac-arm64/latest.json'
const DOWNLOAD_PAGE_URL = 'https://updates.example.test/download'
const RELEASE_VERSION = '99.0.0'

function makeUpdate(): { publicKey: string; envelope: string } {
  const { publicKey, privateKey } = generateKeyPairSync('ed25519')
  const der = Buffer.from(publicKey.export({ format: 'der', type: 'spki' }))
  const rawPublic = der.subarray(-32).toString('base64')
  const payload = {
    schemaVersion: 1,
    channel: 'stable',
    version: RELEASE_VERSION,
    buildVersion: 99999,
    releasedAt: '2026-12-28T10:00:00Z',
    minMacOS: '13.0',
    minWindows: '10.0.19041',
    rolloutPercent: 100,
    notes: ['Notice when a new version is available', 'Faster tab restoration on startup'],
    notesUrl: 'https://polabrowser.com/changelog',
    downloadPageUrl: DOWNLOAD_PAGE_URL
  }
  const payloadBytes = Buffer.from(JSON.stringify(payload), 'utf8')
  const signature = sign(null, payloadBytes, privateKey).toString('base64')
  const envelope = JSON.stringify({
    format: 'pola-update-envelope-v1',
    payload: payloadBytes.toString('base64'),
    signature
  })
  return { publicKey: rawPublic, envelope }
}

async function noticeFlow(themeId: string): Promise<void> {
  const update = makeUpdate()
  const launched = await launchApp({
    env: {
      POLA_UPDATE_FEED_URL: FEED_URL,
      POLA_UPDATE_PUBLIC_KEY: update.publicKey,
      POLA_BUILD_VERSION: '1010'
    }
  })
  try {
    const { app, page, view } = launched
    await invokeFromPage(page, 'themes.select', { id: themeId })
    await waitFor(async () => (await view()).themes?.resolvedId === themeId)
    for (let index = 0; index < 30; index += 1) {
      await invokeFromPage(page, 'tabs.create', { url: 'about:blank' })
    }
    await app.evaluate(
      async (_electron, payload: { feedUrl: string; envelope: string }) => {
        const hook = (globalThis as Record<string, unknown>).__polaE2E as {
          setUpdaterCapabilityOverride: (capability: string) => void
          setUpdaterTransport: (fetchImpl: unknown) => void
        }
        hook.setUpdaterCapabilityOverride('ready')
        hook.setUpdaterTransport(async (input: string | URL | Request) => {
          if (String(input) === payload.feedUrl) {
            return new Response(payload.envelope, { status: 200, headers: { 'Content-Type': 'application/json' } })
          }
          return new Response('', { status: 404 })
        })
      },
      { feedUrl: FEED_URL, envelope: update.envelope }
    )

    await waitFor(async () => (await view()).updater?.capability === 'ready')
    await invokeFromPage(page, 'updater.check', { interactive: true })
    await waitFor(async () => (await view()).updater?.status === 'available')

    const settingsPage = await waitForWindow(app, '/settings/index.html')
    await expect(settingsPage.getByTestId('updater-status')).toContainText(`Pola ${RELEASE_VERSION} is available`)
    await expect(settingsPage.getByTestId('updater-notes')).toContainText('Notice when a new version is available')
    await expect(settingsPage.getByTestId('updater-download')).toBeVisible()

    const notice = page.getByTestId('update-notice')
    await expect(notice).toContainText(`Pola ${RELEASE_VERSION} is available`)
    await page.getByTestId('update-notice-download').click()
    await waitFor(async () => {
      return Object.values((await view()).tabs).some((tab) => tab.record.url === DOWNLOAD_PAGE_URL)
    })

    await notice.getByText('Later').click()
    await expect(notice).toHaveCount(0)
  } finally {
    await launched.app.close()
    await cleanupUserData(launched.userDataDir)
  }
}

test('updater: shows a notice and opens the download page', async () => {
  await noticeFlow('system')
})

test('updater: the notice stays clickable over the tab list in Glass', async () => {
  await noticeFlow('glass')
})

test('updater: the app menu item opens Settings', async () => {
  test.skip(process.platform !== 'darwin', 'only macOS has an application menu')
  const launched = await launchApp()
  try {
    const { app } = launched
    const enabled = await app.evaluate(({ Menu }) => {
      const items = Menu.getApplicationMenu()?.items[0]?.submenu?.items ?? []
      const item = items.find((entry) => entry.label.startsWith('Check for Updates'))
      if (item?.enabled) {
        item.click()
      }
      return item?.enabled ?? false
    })
    expect(enabled).toBe(true)

    const settingsPage = await waitForWindow(app, '/settings/index.html')
    await expect(settingsPage.getByTestId('updater-status')).toBeVisible()
  } finally {
    await launched.app.close()
    await cleanupUserData(launched.userDataDir)
  }
})
