import { useState } from 'react'
import type { ReactNode } from 'react'
import { profileLabel } from '@/shared/common/profiles'
import type { ExtensionInfo, ExtensionUpdateResult, Profile, ViewState } from '@/shared/common/types'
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

interface UpdateFeedback {
  tone: 'ok' | 'warning' | 'error'
  text: string
}

function profileNames(profileIds: string[], profiles: Profile[]): string {
  const names: string[] = []
  for (const profileId of profileIds) {
    const profile = profiles.find((item) => item.id === profileId)
    if (profile) {
      names.push(profileLabel(profile))
    } else {
      names.push(profileId)
    }
  }
  return names.join(', ')
}

function updateFeedbackFor(result: ExtensionUpdateResult, profiles: Profile[]): UpdateFeedback {
  if (result.updated.length === 0 && result.failed.length === 0) {
    if (result.checked === 0) {
      return { tone: 'ok', text: t('No extensions from the Chrome Web Store are installed.') }
    }
    if (result.upToDate === 1) {
      return { tone: 'ok', text: t('The Chrome Web Store extension is up to date.') }
    }
    return { tone: 'ok', text: t('All {count} Chrome Web Store extensions are up to date.', { count: result.upToDate }) }
  }
  const parts: string[] = []
  if (result.updated.length === 1) {
    const entry = result.updated[0]
    parts.push(t('Updated {name} to {version}.', { name: entry.name, version: entry.toVersion }))
  } else if (result.updated.length > 1) {
    const names = result.updated.map((entry) => `${entry.name} to ${entry.toVersion}`)
    parts.push(t('Updated {count} extensions: {names}.', { count: result.updated.length, names: names.join(', ') }))
  }
  let hasProfileWarning = false
  for (const entry of result.updated) {
    if (entry.failedProfiles.length > 0) {
      hasProfileWarning = true
      const labels = profileNames(entry.failedProfiles, profiles)
      parts.push(t("Couldn't turn on {name} in: {profiles}.", { name: entry.name, profiles: labels }))
    }
  }
  for (const failure of result.failed) {
    let failureText = failure.error
    if (!failureText.endsWith('.')) {
      failureText = `${failureText}.`
    }
    parts.push(t("Couldn't update {name}: {error}", { name: failure.name, error: failureText }))
  }
  if (result.updated.length === 0) {
    return { tone: 'error', text: parts.join(' ') }
  }
  if (result.failed.length > 0 || hasProfileWarning) {
    return { tone: 'warning', text: parts.join(' ') }
  }
  return { tone: 'ok', text: parts.join(' ') }
}

export function ExtensionsSection({ view }: { view: ViewState }) {
  const [error, setError] = useState('')
  const [expanded, setExpanded] = useState<Record<string, boolean>>({})
  const [updateFeedback, setUpdateFeedback] = useState<UpdateFeedback | null>(null)
  const [updating, setUpdating] = useState(false)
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

  const checkForUpdates = () => {
    void (async () => {
      setError('')
      setUpdateFeedback(null)
      setUpdating(true)
      try {
        const result = (await invokeOrThrow('extensions.checkForUpdates')) as ExtensionUpdateResult
        setUpdateFeedback(updateFeedbackFor(result, profiles))
      } catch (caught) {
        setError(caught instanceof Error ? caught.message : String(caught))
      } finally {
        setUpdating(false)
      }
    })()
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
    errorBox = <div className="settings-error" role="alert">{error}</div>
  }
  let updatesLabel = t('Check for updates')
  if (updating) {
    updatesLabel = t('Checking…')
  }
  let feedbackBox: ReactNode = null
  if (updating) {
    feedbackBox = (
      <div className="settings-hint" role="status" aria-live="polite">
        {t('Checking for updates…')}
      </div>
    )
  } else if (updateFeedback) {
    let feedbackClass = 'settings-ok'
    let feedbackRole: 'status' | 'alert' = 'status'
    let feedbackLive: 'polite' | 'assertive' = 'polite'
    if (updateFeedback.tone === 'warning') {
      feedbackClass = 'settings-warning'
    } else if (updateFeedback.tone === 'error') {
      feedbackClass = 'settings-error'
      feedbackRole = 'alert'
      feedbackLive = 'assertive'
    }
    feedbackBox = (
      <div
        className={feedbackClass}
        role={feedbackRole}
        aria-live={feedbackLive}
        data-testid="extensions-updates-status"
      >
        {updateFeedback.text}
      </div>
    )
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
      <FormGroup>
        <FormRow
          label={t('Extension updates')}
          sub={t("Extensions from the Chrome Web Store don't update automatically. Folder extensions are updated by replacing their files.")}
        >
          <Button disabled={updating} onClick={checkForUpdates}>
            {updatesLabel}
          </Button>
        </FormRow>
      </FormGroup>
      {feedbackBox}
      {emptyBox}
      {view.extensions.map(renderExtension)}
    </div>
  )
}
