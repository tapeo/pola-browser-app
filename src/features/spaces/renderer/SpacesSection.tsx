import { useState } from 'react'
import type { ReactNode } from 'react'

import { PROFILE_EMOJIS } from '@/shared/common/constants'
import { nextEmoji, profileLabel } from '@/shared/common/profiles'
import type { ViewState } from '@/shared/common/types'
import { t } from '@/shared/renderer/i18n'
import { invokeOrThrow } from '@/shared/renderer/pola'
import {
  Button,
  EmojiPicker,
  FormGroup,
  FormRow,
  IconButton,
  PopUpButton,
  TextField,
  showEmojiPanel
} from '@/shared/renderer/ui/components'

interface Props {
  view: ViewState
}

interface RenameDraft {
  id: string
  name: string
}

export function SpacesSection({ view }: Props): ReactNode {
  const [newName, setNewName] = useState('')
  const [newEmoji, setNewEmoji] = useState(() => nextEmoji(view.spaces.map((space) => space.emoji)))
  const [rename, setRename] = useState<RenameDraft | null>(null)
  const [error, setError] = useState('')

  const run = async (action: () => Promise<unknown>): Promise<void> => {
    setError('')
    try {
      await action()
    } catch (caught) {
      let message: string
      if (caught instanceof Error) {
        message = caught.message
      } else {
        message = String(caught)
      }
      setError(message)
    }
  }

  const createSpace = (): void => {
    const name = newName
    const emoji = newEmoji
    const used = view.spaces.map((space) => space.emoji)
    used.push(emoji)
    setNewName('')
    setNewEmoji(nextEmoji(used))
    void run(() => invokeOrThrow('spaces.create', { name, emoji, activate: false }))
  }

  const saveRename = (spaceId: string): void => {
    let name = ''
    if (rename) {
      name = rename.name
    }
    setRename(null)
    void run(() => invokeOrThrow('spaces.rename', { spaceId, name }))
  }

  const changeEmoji = (spaceId: string, name: string, emoji: string): void => {
    void run(() => invokeOrThrow('spaces.rename', { spaceId, name, emoji }))
  }

  const setDefaultProfile = (spaceId: string, profileId: string): void => {
    void run(() => invokeOrThrow('spaces.setDefaultProfile', { spaceId, profileId }))
  }

  const move = (spaceId: string, beforeSpaceId: string | null): void => {
    void run(() => invokeOrThrow('spaces.move', { spaceId, beforeSpaceId }))
  }

  const remove = (spaceId: string): void => {
    void run(() => invokeOrThrow('spaces.delete', { spaceId }))
  }

  const rows = view.spaces.map((space, index) => {
    const renaming = rename !== null && rename.id === space.id
    let labelName: ReactNode
    let renameButton: ReactNode
    if (renaming && rename) {
      labelName = (
        <TextField
          autoFocus
          value={rename.name}
          onChange={(event) => setRename({ id: space.id, name: event.target.value })}
          onKeyDown={(event) => {
            if (event.key === 'Enter') {
              saveRename(space.id)
            } else if (event.key === 'Escape') {
              setRename(null)
            }
          }}
        />
      )
      renameButton = (
        <Button small variant="primary" onClick={() => saveRename(space.id)}>
          {t('Save')}
        </Button>
      )
    } else {
      labelName = <span className="space-row-name">{space.name}</span>
      renameButton = (
        <Button small onClick={() => setRename({ id: space.id, name: space.name })}>
          {t('Rename')}
        </Button>
      )
    }

    let beforeUp: string | null = null
    if (index > 0) {
      beforeUp = view.spaces[index - 1].id
    }
    let beforeDown: string | null = null
    if (index + 2 < view.spaces.length) {
      beforeDown = view.spaces[index + 2].id
    }
    const label = (
      <span className="space-row-label">
        <EmojiPicker
          value={space.emoji}
          options={PROFILE_EMOJIS}
          label={t('Space emoji for {name}', { name: space.name })}
          allowCustom
          onShowAll={showEmojiPanel}
          onChange={(emoji) => changeEmoji(space.id, space.name, emoji)}
        />
        {labelName}
      </span>
    )
    return (
      <FormRow key={space.id} label={label}>
        <PopUpButton
          className="space-row-profile"
          aria-label={t('Default profile for {name}', { name: space.name })}
          value={space.defaultProfileId}
          onChange={(event) => setDefaultProfile(space.id, event.target.value)}
        >
          {view.profiles.map((profile) => (
            <option key={profile.id} value={profile.id}>
              {profileLabel(profile)}
            </option>
          ))}
        </PopUpButton>
        <IconButton
          small
          icon="chevronUp"
          label={t('Move up')}
          disabled={index === 0}
          onClick={() => move(space.id, beforeUp)}
        />
        <IconButton
          small
          icon="chevronDown"
          label={t('Move down')}
          disabled={index === view.spaces.length - 1}
          onClick={() => move(space.id, beforeDown)}
        />
        {renameButton}
        <Button small disabled={view.spaces.length <= 1} onClick={() => remove(space.id)}>
          {t('Delete')}
        </Button>
      </FormRow>
    )
  })

  let windowHint: ReactNode = null
  if (view.windowCount > 1 && view.settings.sharedWindowTabs !== true) {
    windowHint = <p className="settings-hint">{t('You are editing the spaces of the last used window.')}</p>
  }
  let errorNode: ReactNode = null
  if (error) {
    errorNode = <div className="settings-error">{error}</div>
  }

  return (
    <div className="settings-section spaces-section">
      <h2>{t('Spaces')}</h2>
      <p className="settings-hint">{t('The order also applies to the space switcher and Ctrl+1…9.')}</p>
      {windowHint}
      {errorNode}
      <FormGroup>
        {rows}
        <FormRow label={t('New space')}>
          <EmojiPicker
            value={newEmoji}
            options={PROFILE_EMOJIS}
            label={t('New space emoji')}
            allowCustom
            onShowAll={showEmojiPanel}
            onChange={setNewEmoji}
          />
          <TextField
            placeholder={t('Space name')}
            value={newName}
            onChange={(event) => setNewName(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter' && newName.trim()) {
                createSpace()
              }
            }}
          />
          <Button variant="primary" disabled={!newName.trim()} onClick={createSpace}>
            {t('Create')}
          </Button>
        </FormRow>
      </FormGroup>
    </div>
  )
}
