import { useCallback, useEffect, useState } from 'react'
import type { ReactNode } from 'react'
import type { ViewState } from '@/shared/common/types'
import { invokeOrThrow } from '@/shared/renderer/pola'
import { t } from '@/shared/renderer/i18n'
import { Button, FormGroup, FormRow, IconButton, Switch, TextField } from '@/shared/renderer/ui/components'
import type { PasswordEntryMeta, PasswordImportResult, PasswordListResult } from '../shared/types'
import './passwords.css'

interface EditingState {
  id: string
  site: string
  username: string
  password: string
}

function messageOf(error: unknown): string {
  if (error instanceof Error) {
    return error.message
  }
  return String(error)
}

function siteInitial(site: string): string {
  const trimmed = site.trim()
  if (!trimmed) {
    return '?'
  }
  return trimmed.slice(0, 1).toUpperCase()
}

export function PasswordsSection({ view }: { view: ViewState }) {
  const [entries, setEntries] = useState<PasswordEntryMeta[]>([])
  const [supported, setSupported] = useState(view.passwords?.supported !== false)
  const [corrupted, setCorrupted] = useState(false)
  const [loaded, setLoaded] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [search, setSearch] = useState('')
  const [revealedId, setRevealedId] = useState<string | null>(null)
  const [revealedPassword, setRevealedPassword] = useState('')
  const [editing, setEditing] = useState<EditingState | null>(null)
  const [confirmingId, setConfirmingId] = useState<string | null>(null)
  const [menuId, setMenuId] = useState<string | null>(null)
  const [adding, setAdding] = useState(false)
  const [newSite, setNewSite] = useState('')
  const [newUsername, setNewUsername] = useState('')
  const [newPassword, setNewPassword] = useState('')

  const revision = view.passwords?.revision ?? 0
  const enabled = view.passwords?.enabled === true
  const addSiteDraft = view.passwords?.addSite ?? null

  const refresh = useCallback(async () => {
    try {
      const result = (await invokeOrThrow('passwords.list')) as PasswordListResult
      setEntries(result.entries)
      setSupported(result.supported)
      setCorrupted(result.corrupted)
      setLoaded(true)
    } catch (caught) {
      setError(messageOf(caught))
      setLoaded(true)
    }
  }, [])

  useEffect(() => {
    void refresh()
  }, [refresh, revision])

  useEffect(() => {
    if (!addSiteDraft) {
      return
    }
    setEditing(null)
    setConfirmingId(null)
    setMenuId(null)
    setNewSite(addSiteDraft)
    setNewUsername('')
    setNewPassword('')
    setAdding(true)
    void invokeOrThrow('passwords.consumeAddSite')
  }, [addSiteDraft])

  const run = async (action: () => Promise<void>): Promise<void> => {
    setError('')
    setNotice('')
    try {
      await action()
    } catch (caught) {
      setError(messageOf(caught))
    }
  }

  const toggleReveal = (entry: PasswordEntryMeta): void => {
    if (revealedId === entry.id) {
      setRevealedId(null)
      setRevealedPassword('')
      return
    }
    void run(async () => {
      const password = (await invokeOrThrow('passwords.reveal', { id: entry.id })) as string
      setRevealedId(entry.id)
      setRevealedPassword(password)
    })
  }

  const copyEntry = (entry: PasswordEntryMeta): void => {
    void run(async () => {
      await invokeOrThrow('passwords.copy', { id: entry.id })
      setNotice(t('Copied'))
    })
  }

  const saveNew = (): void => {
    if (!newSite.trim() || !newUsername.trim()) {
      setError(t('Site and username are required.'))
      return
    }
    if (!newPassword) {
      setError(t('Password is required.'))
      return
    }
    void run(async () => {
      await invokeOrThrow('passwords.add', {
        site: newSite,
        username: newUsername,
        password: newPassword
      })
      setNewSite('')
      setNewUsername('')
      setNewPassword('')
      setAdding(false)
      await refresh()
    })
  }

  const saveEdit = (): void => {
    if (!editing) {
      return
    }
    if (!editing.site.trim() || !editing.username.trim()) {
      setError(t('Site and username are required.'))
      return
    }
    void run(async () => {
      await invokeOrThrow('passwords.update', {
        id: editing.id,
        site: editing.site,
        username: editing.username,
        password: editing.password
      })
      setEditing(null)
      await refresh()
    })
  }

  const removeEntry = (entry: PasswordEntryMeta): void => {
    void run(async () => {
      await invokeOrThrow('passwords.remove', { id: entry.id })
      setConfirmingId(null)
      setMenuId(null)
      await refresh()
    })
  }

  const importCsv = (): void => {
    void run(async () => {
      const result = (await invokeOrThrow('passwords.importCsv')) as PasswordImportResult | null
      if (!result) {
        return
      }
      setNotice(t('Imported passwords: {count}', { count: result.imported }))
      await refresh()
    })
  }

  const exportCsv = (): void => {
    void run(async () => {
      const target = (await invokeOrThrow('passwords.exportCsv')) as string | null
      if (!target) {
        return
      }
      setNotice(t('Exported to {path}', { path: target }))
    })
  }

  const normalizedSearch = search.trim().toLowerCase()
  let visibleEntries = entries
  if (normalizedSearch) {
    visibleEntries = entries.filter((entry) => {
      if (entry.site.toLowerCase().includes(normalizedSearch)) {
        return true
      }
      return entry.username.toLowerCase().includes(normalizedSearch)
    })
  }
  const writable = supported && !corrupted

  let errorNode: ReactNode = null
  if (error) {
    errorNode = <div className="settings-error">{error}</div>
  }
  let noticeNode: ReactNode = null
  if (notice) {
    noticeNode = <div className="settings-ok">{notice}</div>
  }
  let warningNode: ReactNode = null
  if (!supported) {
    warningNode = (
      <div className="settings-warning">
        {t('Pola cannot store passwords on this computer because no secure keyring is available.')}
      </div>
    )
  } else if (corrupted) {
    warningNode = (
      <div className="settings-warning">
        {t('Pola cannot read the password vault and will not overwrite it.')}
      </div>
    )
  }

  let emptyNode: ReactNode = null
  if (loaded && visibleEntries.length === 0) {
    emptyNode = <div className="passwords-empty">{t('No passwords saved yet.')}</div>
  }

  return (
    <div className="settings-section">
      <h2>{t('Passwords')}</h2>
      <p className="settings-hint">{t('Passwords stay on this computer.')}</p>
      {warningNode}
      {errorNode}
      {noticeNode}
      <FormGroup>
        <FormRow label={t('Propose to save and fill passwords')}>
          <Switch
            label={t('Propose to save and fill passwords')}
            checked={enabled}
            disabled={!supported}
            onChange={(next) => {
              void run(async () => {
                await invokeOrThrow('passwords.setEnabled', { enabled: next })
              })
            }}
          />
        </FormRow>
      </FormGroup>
      {supported ? (
        <>
          <FormGroup>
            <FormRow label={t('Saved passwords')}>
              {writable ? (
                <Button
                  small
                  variant="primary"
                  onClick={() => {
                    setEditing(null)
                    setConfirmingId(null)
                    setMenuId(null)
                    setAdding((current) => !current)
                  }}
                >
                  {t('Add password')}
                </Button>
              ) : null}
              {writable ? (
                <Button small onClick={importCsv}>
                  {t('Import CSV')}
                </Button>
              ) : null}
              {writable ? (
                <Button small onClick={exportCsv}>
                  {t('Export CSV')}
                </Button>
              ) : null}
            </FormRow>
          </FormGroup>
          {adding && writable ? (
            <div className="passwords-editor">
              <div className="passwords-editor-fields">
                <TextField
                  aria-label={t('Site address')}
                  placeholder={t('Site address')}
                  value={newSite}
                  onChange={(event) => setNewSite(event.target.value)}
                />
                <TextField
                  aria-label={t('Username')}
                  placeholder={t('Username')}
                  value={newUsername}
                  onChange={(event) => setNewUsername(event.target.value)}
                />
                <TextField
                  type="password"
                  aria-label={t('Password')}
                  placeholder={t('Password')}
                  value={newPassword}
                  onChange={(event) => setNewPassword(event.target.value)}
                />
              </div>
              <div className="passwords-editor-actions">
                <Button small onClick={() => setAdding(false)}>
                  {t('Cancel')}
                </Button>
                <Button small variant="primary" onClick={saveNew}>
                  {t('Save')}
                </Button>
              </div>
            </div>
          ) : null}
          <div className="settings-toolbar passwords-toolbar">
            <TextField
              aria-label={t('Search passwords')}
              placeholder={t('Search passwords')}
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
          </div>
          {emptyNode}
          {visibleEntries.length > 0 ? (
            <div className="passwords-group">
              <FormGroup>
              {visibleEntries.map((entry) => {
                if (editing && editing.id === entry.id) {
                  return (
                    <div className="passwords-row" key={entry.id}>
                      <div className="passwords-editor">
                        <div className="passwords-editor-fields">
                          <TextField
                            aria-label={t('Site address')}
                            placeholder={t('Site address')}
                            value={editing.site}
                            onChange={(event) =>
                              setEditing({ ...editing, site: event.target.value })
                            }
                          />
                          <TextField
                            aria-label={t('Username')}
                            placeholder={t('Username')}
                            value={editing.username}
                            onChange={(event) =>
                              setEditing({ ...editing, username: event.target.value })
                            }
                          />
                          <TextField
                            type="password"
                            aria-label={t('Password')}
                            placeholder={t('Leave the password empty to keep the current one')}
                            value={editing.password}
                            onChange={(event) =>
                              setEditing({ ...editing, password: event.target.value })
                            }
                          />
                        </div>
                        <div className="passwords-editor-actions">
                          <Button small onClick={() => setEditing(null)}>
                            {t('Cancel')}
                          </Button>
                          <Button small variant="primary" onClick={saveEdit}>
                            {t('Save')}
                          </Button>
                        </div>
                      </div>
                    </div>
                  )
                }
                let usernameLabel = entry.username
                if (!usernameLabel) {
                  usernameLabel = t('No username')
                }
                let revealLabel = t('Show password')
                let revealIcon: 'show' | 'hide' = 'show'
                if (revealedId === entry.id) {
                  revealLabel = t('Hide password')
                  revealIcon = 'hide'
                }
                return (
                  <div className="passwords-row" key={entry.id}>
                    <span className="passwords-row-icon" aria-hidden="true">
                      {siteInitial(entry.site)}
                    </span>
                    <div className="passwords-row-text">
                      <span className="passwords-row-site">{entry.site}</span>
                      <span className="passwords-row-username">{usernameLabel}</span>
                      {revealedId === entry.id ? (
                        <span className="passwords-row-secret">{revealedPassword}</span>
                      ) : null}
                    </div>
                    <div className="passwords-row-actions">
                      <IconButton
                        small
                        icon={revealIcon}
                        label={revealLabel}
                        active={revealedId === entry.id}
                        onClick={() => toggleReveal(entry)}
                      />
                      <IconButton
                        small
                        icon="copy"
                        label={t('Copy password')}
                        onClick={() => copyEntry(entry)}
                      />
                      {writable ? (
                        <IconButton
                          small
                          icon="more"
                          label={t('More')}
                          expanded={menuId === entry.id}
                          hasPopup="menu"
                          onClick={() => {
                            setConfirmingId(null)
                            if (menuId === entry.id) {
                              setMenuId(null)
                            } else {
                              setMenuId(entry.id)
                            }
                          }}
                        />
                      ) : null}
                    </div>
                    {menuId === entry.id && writable ? (
                      <div className="passwords-row-menu" role="menu">
                        {confirmingId === entry.id ? (
                          <div className="passwords-row-menu-confirm">
                            <span className="passwords-row-menu-question">{t('Delete this password?')}</span>
                            <div className="passwords-row-menu-actions">
                              <Button
                                small
                                onClick={() => {
                                  setConfirmingId(null)
                                  setMenuId(null)
                                }}
                              >
                                {t('Cancel')}
                              </Button>
                              <Button small onClick={() => removeEntry(entry)}>
                                {t('Delete')}
                              </Button>
                            </div>
                          </div>
                        ) : (
                          <>
                            <Button
                              small
                              variant="plain"
                              onClick={() => {
                                setMenuId(null)
                                setAdding(false)
                                setEditing({
                                  id: entry.id,
                                  site: entry.url || entry.site,
                                  username: entry.username,
                                  password: ''
                                })
                              }}
                            >
                              {t('Edit')}
                            </Button>
                            <Button
                              small
                              variant="plain"
                              onClick={() => setConfirmingId(entry.id)}
                            >
                              {t('Delete')}
                            </Button>
                          </>
                        )}
                      </div>
                    ) : null}
                  </div>
                )
              })}
              </FormGroup>
            </div>
          ) : null}
        </>
      ) : null}
    </div>
  )
}
