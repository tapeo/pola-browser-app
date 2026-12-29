import { expect, test } from '@playwright/test'
import type { ElectronApplication } from '@playwright/test'
import { cleanupUserData, invokeFromPage, launchApp, waitFor, waitForWindow } from '../harness/app'

async function answerDialog(app: ElectronApplication, response: number): Promise<void> {
  await app.evaluate((_electron, message: number) => {
    const hook = (globalThis as Record<string, unknown>).__polaE2E as { setDialogStub: (next: unknown) => void }
    hook.setDialogStub({ message })
  }, response)
}

async function dialogMessages(app: ElectronApplication): Promise<string[]> {
  return app.evaluate(() => {
    const hook = (globalThis as Record<string, unknown>).__polaE2E as { getDialogCalls: () => { message: string }[] }
    return hook.getDialogCalls().map((call) => call.message)
  })
}

test('spaces settings: create, rename, emoji, profile, reorder and delete', async () => {
  let launched = await launchApp()
  const userDataDir = launched.userDataDir
  try {
    const { app, page, view } = launched
    const personal = (await view()).spaces[0]
    expect((await view()).spaces).toHaveLength(1)
    expect((await view()).windowCount).toBe(1)

    const invalidCreate = await invokeFromPage(page, 'spaces.create', { name: 'Bad', emoji: 'ab' })
    expect((invalidCreate as { ok: boolean }).ok).toBe(false)
    const invalidRename = await invokeFromPage(page, 'spaces.rename', {
      spaceId: personal.id,
      name: personal.name,
      emoji: 'ab'
    })
    expect((invalidRename as { ok: boolean }).ok).toBe(false)

    await invokeFromPage(page, 'profiles.create', { name: 'Work' })
    await waitFor(async () => (await view()).profiles.length === 2)
    const workProfileId = (await view()).profiles.find((profile) => profile.name === 'Work')!.id

    await invokeFromPage(page, 'shell.openSettings', { section: 'spaces' })
    const settings = await waitForWindow(app, '/settings/index.html')
    await expect(settings.getByRole('heading', { name: 'Spaces' })).toBeVisible()
    await expect(settings.getByText('The order also applies to the space switcher and Ctrl+1…9.')).toBeVisible()

    await settings.getByLabel('New space emoji').click()
    await settings.getByRole('radio', { name: 'Study' }).click()
    await settings.getByPlaceholder('Space name').fill('Projects')
    await settings.getByRole('button', { name: 'Create' }).click()
    await waitFor(async () => (await view()).spaces.length === 2)
    const created = await view()
    expect(created.activeSpaceId).toBe(personal.id)
    const projects = created.spaces.find((space) => space.name === 'Projects')!
    expect(projects.emoji).toBe('🎓')
    expect(projects.defaultProfileId).toBe(created.profiles[0].id)
    expect(settings.getByText('You are editing the spaces of the last used window.')).toHaveCount(0)

    const secondRow = settings.locator('.ui-form-row').nth(1)
    await secondRow.getByRole('button', { name: 'Rename' }).click()
    const renameInput = secondRow.locator('input.ui-text-field')
    await renameInput.fill('Office')
    await renameInput.press('Enter')
    await waitFor(async () => (await view()).spaces.some((space) => space.name === 'Office'))
    expect((await view()).activeSpaceId).toBe(personal.id)

    await settings.getByLabel('Space emoji for Office').click()
    const emojiDialog = settings.getByRole('dialog', { name: 'Choose an emoji' })
    await expect(emojiDialog).toBeVisible()
    await settings.getByRole('radio', { name: 'Games' }).click()
    await expect(emojiDialog).toBeHidden()
    await waitFor(async () => {
      return (await view()).spaces.find((space) => space.name === 'Office')?.emoji === '🎮'
    })

    const officeProfile = settings.getByLabel('Default profile for Office')
    await officeProfile.selectOption(workProfileId)
    await waitFor(async () => {
      return (await view()).spaces.find((space) => space.name === 'Office')?.defaultProfileId === workProfileId
    })

    await settings.getByRole('button', { name: 'Move up' }).nth(1).click()
    await waitFor(async () => (await view()).spaces[0].name === 'Office')
    await expect(settings.getByRole('button', { name: 'Move up' }).nth(0)).toBeDisabled()
    await expect(settings.getByRole('button', { name: 'Move down' }).nth(1)).toBeDisabled()

    await launched.app.close()
    launched = await launchApp({ userDataDir })
    const restarted = await launched.view()
    expect(restarted.spaces.map((space) => space.name)).toEqual(['Office', 'Personal'])
    const restartedOffice = restarted.spaces[0]
    expect(restartedOffice.emoji).toBe('🎮')
    expect(restartedOffice.defaultProfileId).toBe(workProfileId)

    await invokeFromPage(launched.page, 'shell.openSettings', { section: 'spaces' })
    const reopened = await waitForWindow(launched.app, '/settings/index.html')
    await expect(reopened.getByRole('heading', { name: 'Spaces' })).toBeVisible()

    await answerDialog(launched.app, 1)
    const officeRow = reopened.locator('.ui-form-row').nth(0)
    await officeRow.getByRole('button', { name: 'Delete' }).click()
    await waitFor(async () => (await dialogMessages(launched.app)).length === 1)
    expect((await dialogMessages(launched.app))[0]).toBe('Delete the space "Office"?')
    await reopened.waitForTimeout(150)
    expect((await launched.view()).spaces).toHaveLength(2)

    await answerDialog(launched.app, 0)
    await reopened.locator('.ui-form-row').nth(0).getByRole('button', { name: 'Delete' }).click()
    await waitFor(async () => (await launched.view()).spaces.length === 1)
    expect((await dialogMessages(launched.app))[0]).toBe('Delete the space "Office"?')
    expect((await launched.view()).spaces[0].name).toBe('Personal')
    await expect(reopened.locator('.ui-form-row').nth(0).getByRole('button', { name: 'Delete' })).toBeDisabled()
  } finally {
    await launched.app.close()
    await cleanupUserData(userDataDir)
  }
})

test('spaces settings: German rows fit at 640 px', async () => {
  const launched = await launchApp()
  try {
    const { app, page } = launched
    await invokeFromPage(page, 'spaces.create', { name: 'Einkaufsliste für das ganze Haus', activate: false })
    await invokeFromPage(page, 'shell.updateSettings', { patch: { language: 'de' } })
    await invokeFromPage(page, 'shell.openSettings', { section: 'spaces' })
    const settings = await waitForWindow(app, '/settings/index.html')
    await expect(settings.getByRole('heading', { name: 'Bereiche' })).toBeVisible()
    await app.evaluate(({ BrowserWindow }) => {
      const win = BrowserWindow.getAllWindows().find((item) => item.webContents.getURL().includes('/settings/index.html'))
      win?.setSize(640, 680)
    })
    await settings.waitForTimeout(200)
    const layout = await settings.evaluate(() => {
      const group = document.querySelector('.spaces-section .ui-form-group')
      const section = document.querySelector('.spaces-section')
      if (!group || !section) {
        return null
      }
      const groupRect = group.getBoundingClientRect()
      const controls = [...group.querySelectorAll('.ui-form-row button, .ui-form-row select')]
      const clipped = controls.some((control) => {
        const rect = control.getBoundingClientRect()
        return rect.left < groupRect.left - 0.5 || rect.right > groupRect.right + 0.5
      })
      return { clipped, overflow: section.scrollWidth > section.clientWidth + 1 }
    })
    expect(layout).toEqual({ clipped: false, overflow: false })
    await expect(settings.getByRole('button', { name: 'Umbenennen' }).first()).toBeVisible()
    await expect(settings.getByRole('button', { name: 'Nach oben' }).first()).toBeVisible()
  } finally {
    await launched.app.close()
    await cleanupUserData(launched.userDataDir)
  }
})
