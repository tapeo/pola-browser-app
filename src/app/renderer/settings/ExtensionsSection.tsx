import { useState } from 'react'
import type { ReactNode } from 'react'
import { profileLabel } from '@/shared/common/profiles'
import type { ExtensionInfo, Profile, ViewState } from '@/shared/common/types'
import { invokeOrThrow } from '@/shared/renderer/pola'
import { t } from '@/shared/renderer/i18n'
import { Button, FormGroup, FormRow, Switch } from '@/shared/renderer/ui/components'

function sectionHint(profileCount: number) {
  if (profileCount > 1) {
    return (
      <>
        {t('Extensions you add are turned on in every profile, including profiles you create later. Turn one off in a profile to stop using it there: its settings in that profile are kept. Not every Chrome API is supported: extensions that use')}{' '}
        <code>chrome.identity</code> {t('may not work.')}
      </>
    )
  }
  return (
    <>
      {t('Add extensions from the Chrome Web Store or from a folder on your disk. Not every Chrome API is supported: extensions that use')}{' '}
      <code>chrome.identity</code> {t('may not work.')}
    </>
  )
}

function scopeLabel(extension: ExtensionInfo, profiles: Profile[]): string {
  let enabled = 0
  for (const profile of profiles) {
    if (extension.profiles[profile.id] !== 'off') {
      enabled += 1
    }
  }
  if (enabled === 0) {
    return t('Off in all profiles')
  }
  if (enabled === profiles.length) {
    return t('On in all profiles')
  }
  return t('On in {enabled} of {total} profiles', { enabled, total: profiles.length })
}

function extensionSub(extension: ExtensionInfo, profiles: Profile[]): string {
  if (!extension.available) {
    if (extension.source === 'folder') {
      return t('Folder not found: {path}', { path: extension.path })
    }
    return t('Files not found')
  }
  let source = t('Local folder')
  if (extension.source === 'store') {
    source = t('Chrome Web Store')
  }
  const parts = [extension.version, source]
  if (profiles.length > 1) {
    parts.push(scopeLabel(extension, profiles))
  }
  return parts.join(' · ')
}

export function ExtensionsSection({ view }: { view: ViewState }) {
  const [error, setError] = useState('')
  const [expanded, setExpanded] = useState<Record<string, boolean>>({})
  const profiles = view.profiles
  const singleProfile = profiles.length === 1

  const run = async (action: () => Promise<unknown>) => {
    setError('')
    try {
      await action()
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : String(caught))
    }
  }

  const toggle = (extensionId: string, profileId: string, enabled: boolean) => {
    void run(() => invokeOrThrow('extensions.setEnabled', { extensionId, profileId, enabled }))
  }

  const remove = (extensionId: string) => {
    void run(() => invokeOrThrow('extensions.remove', { extensionId, confirm: true }))
  }

  const openStore = () => {
    void run(() => invokeOrThrow('extensions.openStore', { profileId: view.activeProfileId }))
  }

  const openOptions = (extensionId: string) => {
    void run(() => invokeOrThrow('extensions.openOptions', { extensionId, profileId: view.activeProfileId }))
  }

  const loadFolder = () => {
    void run(async () => {
      const result = (await invokeOrThrow('extensions.loadUnpacked', {})) as { id: string; failed: string[] } | null
      if (!result) {
        return
      }
      if (result.failed.length === 0) {
        return
      }
      const infos = (await invokeOrThrow('extensions.refresh')) as ExtensionInfo[]
      const found = infos.find((extension) => extension.id === result.id)
      let name = result.id
      if (found) {
        name = found.name
      }
      const labels: string[] = []
      for (const profileId of result.failed) {
        const profile = profiles.find((item) => item.id === profileId)
        if (profile) {
          labels.push(profileLabel(profile))
        }
      }
      setError(t('"{name}" was added, but couldn\'t be turned on in: {profiles}.', { name, profiles: labels.join(', ') }))
    })
  }

  const toggleExpanded = (extensionId: string) => {
    setExpanded((previous) => {
      const next = { ...previous }
      next[extensionId] = !previous[extensionId]
      return next
    })
  }

  const renderExtension = (extension: ExtensionInfo) => {
    const controls: ReactNode[] = []
    if (singleProfile) {
      const profile = profiles[0]
      const state = extension.profiles[profile.id]
      controls.push(
        <Switch
          key="use"
          checked={state !== 'off'}
          label={t('Use {name}', { name: extension.name })}
          onChange={(next) => toggle(extension.id, profile.id, next)}
        />
      )
    }
    if (extension.hasOptions) {
      const activeState = extension.profiles[view.activeProfileId]
      const optionsDisabled = activeState !== 'on'
      let optionsTitle: string | undefined = undefined
      if (optionsDisabled) {
        optionsTitle = t("Turn it on in this profile to open the extension's settings")
      }
      controls.push(
        <Button
          key="options"
          small
          disabled={optionsDisabled}
          title={optionsTitle}
          onClick={() => openOptions(extension.id)}
        >
          {t('Options')}
        </Button>
      )
    }
    controls.push(
      <Button key="remove" small onClick={() => remove(extension.id)}>
        {t('Remove')}
      </Button>
    )
    if (profiles.length > 4) {
      let expandLabel = t('Choose profiles')
      if (expanded[extension.id]) {
        expandLabel = t('Hide profiles')
      }
      controls.push(
        <Button key="profiles" small onClick={() => toggleExpanded(extension.id)}>
          {expandLabel}
        </Button>
      )
    }
    const profileRows: ReactNode[] = []
    const showProfileRows = profiles.length > 1 && (profiles.length <= 4 || Boolean(expanded[extension.id]))
    if (showProfileRows) {
      for (const profile of profiles) {
        const state = extension.profiles[profile.id]
        let sub: string | undefined = undefined
        if (state === 'error') {
          sub = t("Couldn't load in this profile")
        }
        profileRows.push(
          <FormRow key={profile.id} label={profileLabel(profile)} sub={sub}>
            <Switch
              checked={state !== 'off'}
              label={t('Use {name} in {profile}', { name: extension.name, profile: profile.name })}
              onChange={(next) => toggle(extension.id, profile.id, next)}
            />
          </FormRow>
        )
      }
    }
    return (
      <FormGroup key={extension.id}>
        <FormRow label={extension.name} sub={extensionSub(extension, profiles)}>
          {controls}
        </FormRow>
        {profileRows}
      </FormGroup>
    )
  }

  let errorBox: ReactNode = null
  if (error) {
    errorBox = <div className="settings-error">{error}</div>
  }
  let emptyBox: ReactNode = null
  if (view.extensions.length === 0) {
    emptyBox = (
      <FormGroup>
        <FormRow label={t('No extensions yet')} />
      </FormGroup>
    )
  }

  return (
    <div className="settings-section">
      <h2>{t('Extensions')}</h2>
      <p className="settings-hint">{sectionHint(profiles.length)}</p>
      {errorBox}
      <FormGroup>
        <FormRow label={t('Add extensions')}>
          <Button onClick={openStore}>{t('Open Chrome Web Store')}</Button>
          <Button onClick={loadFolder}>{t('Load folder…')}</Button>
        </FormRow>
      </FormGroup>
      {emptyBox}
      {view.extensions.map(renderExtension)}
    </div>
  )
}
