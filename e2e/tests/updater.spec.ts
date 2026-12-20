import { createHash, generateKeyPairSync, sign } from 'node:crypto'
import { test, expect } from '@playwright/test'
import { cleanupUserData, invokeFromPage, launchApp, waitFor, waitForWindow } from '../harness/app'

const FEED_URL = 'https://updates.example.test/v1/mac-arm64/latest.json'
const ARTIFACT_URL = 'https://updates.example.test/releases/1.0.2/Pola-1.0.2-arm64-mac.zip'
const ZIP_BYTES = Buffer.from('pola-e2e-update-zip-bytes')

function makeUpdate(): { publicKey: string; envelope: string } {
  const { publicKey, privateKey } = generateKeyPairSync('ed25519')
  const der = Buffer.from(publicKey.export({ format: 'der', type: 'spki' }))
  const rawPublic = der.subarray(-32).toString('base64')
  const payload = {
    schemaVersion: 1,
    channel: 'stable',
    version: '1.0.2',
    buildVersion: 1012,
    releasedAt: '2026-12-28T10:00:00Z',
    minMacOS: '13.0',
    rolloutPercent: 100,
    downloadMode: 'direct',
    notes: ['Built-in automatic updates', 'Faster tab restoration on startup'],
    notesUrl: 'https://polabrowser.com/changelog',
    downloadPageUrl: 'https://polabrowser.com/download',
    artifact: {
      url: ARTIFACT_URL,
      sha256: createHash('sha256').update(ZIP_BYTES).digest('hex'),
      size: ZIP_BYTES.length
    }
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

test('updater: check, download, ready notice and restart', async () => {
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
    await app.evaluate(
      async (_electron, payload: { feedUrl: string; artifactUrl: string; envelope: string; zipBase64: string }) => {
        const hook = (globalThis as Record<string, unknown>).__polaE2E as {
          setUpdaterCapabilityOverride: (capability: string) => void
          setUpdaterTransport: (fetchImpl: unknown) => void
          setUpdaterInstallerStub: (stub: unknown) => void
        }
        const zipBytes = Uint8Array.from(Buffer.from(payload.zipBase64, 'base64'))
        const fake = (globalThis as Record<string, unknown>).__updaterE2E as
          | { installed: unknown; quit: boolean }
          | undefined
        const state = fake ?? { installed: null, quit: false }
        ;(globalThis as Record<string, unknown>).__updaterE2E = state
        hook.setUpdaterCapabilityOverride('ready')
        hook.setUpdaterTransport(async (input: string | URL | Request) => {
          const url = String(input)
          if (url === payload.feedUrl) {
            return new Response(payload.envelope, { status: 200, headers: { 'Content-Type': 'application/json' } })
          }
          if (url === payload.artifactUrl) {
            return new Response(zipBytes, { status: 200, headers: { 'Content-Type': 'application/zip' } })
          }
          return new Response('', { status: 404 })
        })
        hook.setUpdaterInstallerStub({
          install: async (zipPath: string, release: { version: string }) => {
            state.installed = { zipPath, version: release.version }
          },
          quitAndInstall: () => {
            state.quit = true
          }
        })
      },
      {
        feedUrl: FEED_URL,
        artifactUrl: ARTIFACT_URL,
        envelope: update.envelope,
        zipBase64: ZIP_BYTES.toString('base64')
      }
    )

    await waitFor(async () => (await view()).updater?.capability === 'ready')
    await invokeFromPage(page, 'updater.setSettings', { autoDownload: false })
    await invokeFromPage(page, 'updater.check', { interactive: true })
    await waitFor(async () => (await view()).updater?.status === 'available')

    const settingsPage = await waitForWindow(app, '/settings/index.html')
    await expect(settingsPage.getByTestId('updater-status')).toContainText('Pola 1.0.2 is available')
    await expect(settingsPage.getByTestId('updater-notes')).toContainText('Built-in automatic updates')
    await expect(page.getByTestId('update-notice')).toContainText('Pola 1.0.2 available')

    await settingsPage.getByTestId('updater-download').click()
    await waitFor(async () => (await view()).updater?.status === 'ready')
    const updater = (await view()).updater
    expect(updater?.release?.version).toBe('1.0.2')
    expect(updater?.progress).toBeNull()

    await expect(page.getByTestId('update-notice')).toContainText('Pola 1.0.2 is ready')
    const installed = await app.evaluate(() => {
      return ((globalThis as Record<string, unknown>).__updaterE2E as { installed: unknown }).installed
    })
    expect(installed).toBeTruthy()

    await invokeFromPage(page, 'updater.installAndRestart')
    await waitFor(async () => {
      return app.evaluate(() => {
        return ((globalThis as Record<string, unknown>).__updaterE2E as { quit: boolean }).quit === true
      })
    })
  } finally {
    await launched.app.close()
    await cleanupUserData(launched.userDataDir)
  }
})
