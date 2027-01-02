import { Suspense, lazy, useEffect, useRef, useState } from 'react'
import { PROFILE_EMOJIS } from '@/shared/common/constants'
import { nextEmoji, profileLabel } from '@/shared/common/profiles'
import type { LanguageSetting } from '@/shared/common/i18n'
import type { ViewState } from '@/shared/common/types'
import { invokeOrThrow, usePolaView } from '@/shared/renderer/pola'
import { t } from '@/shared/renderer/i18n'
import { shortcutForCommand } from '@/shared/renderer/platform'
import { useThemeStyles } from '@/shared/renderer/useThemeStyles'
import { DefaultBrowserRow } from '@/features/default-browser/renderer'
import { CloudSyncSection } from '@/features/sync/renderer'
import { LicenseSection } from '@/features/license/renderer'
import { UpdatesCard } from '@/features/updater/renderer'
import { DebugSection } from './DebugSection'
import { WelcomeTourRow } from '@/features/onboarding/renderer'
import { ExtensionsSection } from './ExtensionsSection'
import { ImportSection } from './ImportSection'
import { StatisticsSection } from './StatisticsSection'
import { SiteProfilesGroup } from './SiteProfilesGroup'

const AppearanceSection = lazy(() =>
  import('./AppearanceSection').then((mod) => ({ default: mod.AppearanceSection }))
)
const KeybindingsSection = lazy(() =>
  import('@/features/keybindings/renderer').then((mod) => ({ default: mod.KeybindingsSection }))
)
const HistorySection = lazy(() =>
  import('@/features/history/renderer').then((mod) => ({ default: mod.HistorySection }))
)
const MemorySection = lazy(() =>
  import('@/features/memory/renderer').then((mod) => ({ default: mod.MemorySection }))
)
const PasswordsSection = lazy(() =>
  import('@/features/passwords/renderer').then((mod) => ({ default: mod.PasswordsSection }))
)
const SpacesSection = lazy(() =>
  import('@/features/spaces/renderer').then((mod) => ({ default: mod.SpacesSection }))
)
import {
  Button,
  EmojiPicker,
  FormGroup,
  FormRow,
  PopUpButton,
  SectionHeader,
  Switch,
  TextField,
  showEmojiPanel
} from '@/shared/renderer/ui/components'

const LANGUAGE_OPTIONS: { value: LanguageSetting; label: string }[] = [
  { value: 'system', label: 'System' },
  { value: 'en', label: 'English' },
  { value: 'it', label: 'Italian' },
  { value: 'fr', label: 'French' },
  { value: 'de', label: 'German' },
  { value: 'es', label: 'Spanish' }
]

type Section = 'general' | 'profiles' | 'spaces' | 'appearance' | 'panel' | 'keybindings' | 'extensions' | 'downloads' | 'search' | 'history' | 'passwords' | 'sync' | 'statistics' | 'memory' | 'import' | 'license' | 'about' | 'debug'

const SECTIONS: { id: Section; label: string }[] = [
  { id: 'general', label: 'General' },
  { id: 'profiles', label: 'Profiles' },
  { id: 'spaces', label: 'Spaces' },
  { id: 'appearance', label: 'Appearance' },
  { id: 'panel', label: 'Side panel' },
  { id: 'keybindings', label: 'Shortcuts' },
  { id: 'extensions', label: 'Extensions' },
  { id: 'downloads', label: 'Downloads' },
  { id: 'search', label: 'Search' },
  { id: 'history', label: 'History' },
  { id: 'passwords', label: 'Passwords' },
  { id: 'sync', label: 'Cloud sync' },
  { id: 'statistics', label: 'Statistics' },
  { id: 'memory', label: 'Memory' },
  { id: 'import', label: 'Import' },
  { id: 'license', label: 'License' },
  { id: 'about', label: 'About' }
]

function ProfilesSection({ view }: { view: ViewState }) {
  const [newName, setNewName] = useState('')
  const [newEmoji, setNewEmoji] = useState(() => nextEmoji(view.profiles.map((profile) => profile.emoji)))
  const [renamingId, setRenamingId] = useState<string | null>(null)
  const [renameDraft, setRenameDraft] = useState('')
  const [clearingId, setClearingId] = useState<string | null>(null)
  const [error, setError] = useState('')

  const run = async (action: () => Promise<unknown>) => {
    setError('')
    try {
      await action()
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : String(caught))
    }
  }

  const clearData = async (profileId: string) => {
    setClearingId(profileId)
    await run(() => invokeOrThrow('browsingData.clearProfile', { profileId }))
    setClearingId(null)
  }

  const create = () => {
    const name = newName
    const emoji = newEmoji
    const used = view.profiles.map((profile) => profile.emoji)
    used.push(emoji)
    setNewName('')
    setNewEmoji(nextEmoji(used))
    void run(() => invokeOrThrow('profiles.create', { name, emoji }))
  }

  const changeEmoji = (profileId: string, emoji: string) => {
    void run(async () => {
      try {
        await invokeOrThrow('profiles.setEmoji', { profileId, emoji })
      } catch {
        throw new Error(t('Could not change the profile emoji'))
      }
    })
  }

  return (
    <div className="settings-section">
      <h2>{t('Profiles')}</h2>
      <p className="settings-hint">{t('Each profile has its own cookies, storage, cache, extensions and permissions.')}</p>
      {error ? <div className="settings-error">{error}</div> : null}
      <FormGroup>
        {view.profiles.map((profile) => (
          <FormRow
            key={profile.id}
            label={
              <span className="profile-row-label">
                <EmojiPicker
                  value={profile.emoji}
                  options={PROFILE_EMOJIS}
                  label={t('Profile emoji for {name}', { name: profile.name })}
                  allowCustom
                  onShowAll={showEmojiPanel}
                  onChange={(emoji) => changeEmoji(profile.id, emoji)}
                />
                {renamingId === profile.id ? (
                  <TextField
                    autoFocus
                    value={renameDraft}
                    onChange={(event) => setRenameDraft(event.target.value)}
                    onKeyDown={(event) => {
                      if (event.key === 'Enter') {
                        setRenamingId(null)
                        void run(() => invokeOrThrow('profiles.rename', { profileId: profile.id, name: renameDraft }))
                      } else if (event.key === 'Escape') {
                        setRenamingId(null)
                      }
                    }}
                  />
                ) : (
                  profile.name
                )}
              </span>
            }
          >
            {renamingId === profile.id ? (
              <Button
                small
                variant="primary"
                onClick={() => {
                  setRenamingId(null)
                  void run(() => invokeOrThrow('profiles.rename', { profileId: profile.id, name: renameDraft }))
                }}
              >
                {t('Save')}
              </Button>
            ) : (
              <Button
                small
                onClick={() => {
                  setRenamingId(profile.id)
                  setRenameDraft(profile.name)
                }}
              >
                {t('Rename')}
              </Button>
            )}
            <Button small disabled={clearingId !== null} onClick={() => void clearData(profile.id)}>
              {t('Clear data…')}
            </Button>
            <Button
              small
              disabled={view.profiles.length <= 1}
              onClick={() => void run(() => invokeOrThrow('profiles.delete', { profileId: profile.id }))}
            >
              {t('Delete')}
            </Button>
          </FormRow>
        ))}
        <FormRow label={t('New profile')}>
          <EmojiPicker
            value={newEmoji}
            options={PROFILE_EMOJIS}
            label={t('New profile emoji')}
            allowCustom
            onShowAll={showEmojiPanel}
            onChange={setNewEmoji}
          />
          <TextField
            placeholder={t('Profile name')}
            value={newName}
            onChange={(event) => setNewName(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter' && newName.trim()) {
                create()
              }
            }}
          />
          <Button variant="primary" disabled={!newName.trim()} onClick={create}>
            {t('Create')}
          </Button>
        </FormRow>
      </FormGroup>
      <SiteProfilesGroup view={view} run={run} />
    </div>
  )
}

function PanelSection({ view }: { view: ViewState }) {
  const [url, setUrl] = useState(view.panel.url)
  const [profileId, setProfileId] = useState(view.panel.profileId ?? '')
  const [error, setError] = useState('')
  const [saved, setSaved] = useState(false)

  useEffect(() => {
    if (!url && view.panel.url) {
      setUrl(view.panel.url)
    }
  }, [view.panel.url, url])

  const save = async () => {
    setError('')
    setSaved(false)
    try {
      await invokeOrThrow('sidePanel.setConfig', { url, profileId: profileId || null })
      setSaved(true)
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : String(caught))
    }
  }

  const togglePanelShortcut = shortcutForCommand(view, 'sidePanel.toggle')
  return (
    <div className="settings-section">
      <h2>{t('Side panel')}</h2>
      <p className="settings-hint">
        {t('A page of your choice, shown to the right of the content.')}
        {togglePanelShortcut ? ` ${t('{shortcut} opens and closes it without reloading.', { shortcut: togglePanelShortcut })}` : ''}{' '}
        {t("If you leave the URL empty, it opens your main search engine's home page.")}
      </p>
      {error ? <div className="settings-error">{error}</div> : null}
      {saved ? <div className="settings-ok">{t('Saved')}</div> : null}
      <FormGroup>
        <FormRow label={t('Fixed URL')}>
          <TextField
            wide
            placeholder="https://web.whatsapp.com"
            value={url}
            onChange={(event) => setUrl(event.target.value)}
          />
        </FormRow>
        <FormRow label={t('Profile')}>
          <PopUpButton aria-label={t('Side panel profile')} value={profileId} onChange={(event) => setProfileId(event.target.value)}>
            <option value="">{t('Default')}</option>
            {view.profiles.map((profile) => (
              <option key={profile.id} value={profile.id}>
                {profileLabel(profile)}
              </option>
            ))}
          </PopUpButton>
        </FormRow>
      </FormGroup>
      <Button variant="primary" onClick={() => void save()}>
        {t('Save')}
      </Button>
    </div>
  )
}

function DownloadsSection({ view }: { view: ViewState }) {
  return (
    <div className="settings-section">
      <h2>{t('Downloads')}</h2>
      <p className="settings-hint">
        {t('Choose what happens when a site starts a download. Files go to the download folder under a unique name, like “report (1).pdf”. Downloads still running when Pola quits show as interrupted after a restart.')}
      </p>
      <FormGroup>
        <FormRow label={view.settings.downloadDir} sub={t('Download folder')}>
          <Button small onClick={() => void invokeOrThrow('shell.chooseDownloadDir')}>
            {t('Change folder…')}
          </Button>
        </FormRow>
        <FormRow label={t('When a download starts')}>
          <PopUpButton
            aria-label={t('When a download starts')}
            value={view.settings.downloadPrompt}
            onChange={(event) =>
              void invokeOrThrow('shell.updateSettings', { patch: { downloadPrompt: event.target.value } })
            }
          >
            <option value="confirm">{t('Ask before downloading')}</option>
            <option value="saveAs">{t('Ask where to save')}</option>
            <option value="never">{t('Download without asking')}</option>
          </PopUpButton>
        </FormRow>
      </FormGroup>
    </div>
  )
}

function SearchSection({ view }: { view: ViewState }) {
  const [custom, setCustom] = useState(view.settings.customSearchUrl)
  const [cleared, setCleared] = useState(false)
  useEffect(() => {
    setCustom(view.settings.customSearchUrl)
  }, [view.settings.customSearchUrl])
  useEffect(() => {
    if (!cleared) {
      return
    }
    const timer = setTimeout(() => setCleared(false), 2000)
    return () => clearTimeout(timer)
  }, [cleared])
  const engine = view.settings.searchEngine
  const clearSuggestions = () => {
    void invokeOrThrow('suggestions.clear', {}).then(() => setCleared(true))
  }
  return (
    <div className="settings-section">
      <h2>{t('Search')}</h2>
      <p className="settings-hint">{t('The engine used when you type words instead of a URL in the address field.')}</p>
      <FormGroup>
        <FormRow label={t('Engine')}>
          <PopUpButton
            aria-label={t('Search engine')}
            value={engine}
            onChange={(event) => void invokeOrThrow('shell.updateSettings', { patch: { searchEngine: event.target.value } })}
          >
            <option value="google">Google</option>
            <option value="duckduckgo">DuckDuckGo</option>
            <option value="bing">Bing</option>
            <option value="custom">{t('Custom')}</option>
          </PopUpButton>
        </FormRow>
        {engine === 'custom' ? (
          <FormRow label={t('Search URL')} sub={t('Use %s in place of the query')}>
            <TextField
              wide
              placeholder="https://example.com/search?q=%s"
              value={custom}
              onChange={(event) => setCustom(event.target.value)}
              onBlur={() => void invokeOrThrow('shell.updateSettings', { patch: { customSearchUrl: custom } })}
            />
          </FormRow>
        ) : null}
        <FormRow label={t('Address field suggestions')} sub={t('Sidebar tabs, local visits and searches, per profile')}>
          <Switch
            label={t('Address field suggestions')}
            checked={view.settings.suggestionsEnabled !== false}
            onChange={(next) => void invokeOrThrow('shell.updateSettings', { patch: { suggestionsEnabled: next } })}
          />
        </FormRow>
        <FormRow label={t('Saved suggestions')}>
          {cleared ? (
            <span className="settings-row-value">{t('Cleared')}</span>
          ) : (
            <Button small onClick={clearSuggestions}>
              {t('Clear suggestions')}
            </Button>
          )}
        </FormRow>
      </FormGroup>
    </div>
  )
}

export function Settings() {
  const view = usePolaView()
  useThemeStyles(view)
  const [section, setSection] = useState<Section>('general')
  const [debugUnlocked, setDebugUnlocked] = useState(false)
  const versionClicks = useRef({ count: 0, last: 0 })
  const requestedSection = view?.settingsSection
  const requestedRequest = view?.settingsSectionRequest
  const toggleDebug = () => {
    setDebugUnlocked((unlocked) => {
      const next = !unlocked
      if (!next) {
        setSection((current) => (current === 'debug' ? 'general' : current))
      }
      return next
    })
  }
  const handleVersionClick = () => {
    const now = Date.now()
    const state = versionClicks.current
    state.count = now - state.last < 1500 ? state.count + 1 : 1
    state.last = now
    if (state.count >= 5) {
      state.count = 0
      toggleDebug()
    }
  }
  useEffect(() => {
    if (!requestedSection) {
      return
    }
    const match = SECTIONS.find((item) => item.id === requestedSection)
    if (match) {
      setSection(match.id)
    }
  }, [requestedSection, requestedRequest])
  if (!view) {
    return <div className="settings-root" />
  }
  return (
    <div className="settings-root">
      <nav className="settings-nav" data-region="settings-nav">
        <div className="settings-drag" />
        {(debugUnlocked ? [...SECTIONS, { id: 'debug' as const, label: 'Debug' }] : SECTIONS).map((item) => (
          <button
            key={item.id}
            type="button"
            className={'settings-nav-item' + (section === item.id ? ' active' : '')}
            data-part="settings-nav-item"
            data-active={section === item.id ? 'true' : 'false'}
            onClick={() => setSection(item.id)}
          >
            {t(item.label)}
          </button>
        ))}
      </nav>
      <div className="settings-content" data-region="settings-content">
        <Suspense fallback={null}>
        <div key={section} className="settings-section-swap">
        {section === 'general' ? (
          <div className="settings-section">
            <h2>{t('General')}</h2>
            <FormGroup>
              <FormRow label={t('Language')} sub={t('Use the system language, or choose one for the Pola interface.')}>
                <PopUpButton
                  aria-label={t('Language')}
                  value={view.settings.language}
                  onChange={(event) =>
                    void invokeOrThrow('shell.updateSettings', { patch: { language: event.target.value } })
                  }
                >
                  {LANGUAGE_OPTIONS.map((option) => (
                    <option key={option.value} value={option.value}>
                      {t(option.label)}
                    </option>
                  ))}
                </PopUpButton>
              </FormRow>
              <DefaultBrowserRow />
              <WelcomeTourRow />
              <FormRow
                label={t('Same tabs in every window')}
                sub={t('Show the same spaces, pinned tabs and open tabs in every window, kept in sync.')}
              >
                <Switch
                  label={t('Same tabs in every window')}
                  checked={view.settings.sharedWindowTabs === true}
                  onChange={(next) => void invokeOrThrow('shell.setSharedWindowTabs', { enabled: next })}
                />
              </FormRow>
            </FormGroup>
          </div>
        ) : null}
        {section === 'profiles' ? <ProfilesSection view={view} /> : null}
        {section === 'spaces' ? <SpacesSection view={view} /> : null}
        {section === 'appearance' ? <AppearanceSection view={view} /> : null}
        {section === 'panel' ? <PanelSection view={view} /> : null}
        {section === 'keybindings' ? <KeybindingsSection view={view} /> : null}
        {section === 'extensions' ? <ExtensionsSection view={view} /> : null}
        {section === 'downloads' ? <DownloadsSection view={view} /> : null}
        {section === 'search' ? <SearchSection view={view} /> : null}
        {section === 'history' ? <HistorySection view={view} /> : null}
        {section === 'passwords' ? <PasswordsSection view={view} /> : null}
        {section === 'sync' ? <CloudSyncSection /> : null}
        {section === 'statistics' ? <StatisticsSection view={view} /> : null}
        {section === 'memory' ? <MemorySection view={view} /> : null}
        {section === 'import' ? <ImportSection /> : null}
        {section === 'license' ? <LicenseSection /> : null}
        {section === 'debug' && debugUnlocked ? <DebugSection license={view.license} updater={view.updater} /> : null}
        {section === 'about' ? (
          <div className="settings-section">
            <h2>{t('About')}</h2>
            <FormGroup>
              <FormRow label={t('Version')} sub="Pola" >
                <span
                  className="settings-row-value"
                  data-testid="settings-version"
                  onClick={handleVersionClick}
                >
                  {view.version}
                </span>
              </FormRow>
              <FormRow
                label={t('License')}
                sub={t('Official builds are licensed under the Pola EULA. Source code is available under PolyForm Shield 1.0.0.')}
              />
              <FormRow label={t('Source code')} sub={t('Read, build and modify for permitted purposes. Official signed builds are available at polabrowser.com.')} />
            </FormGroup>
            <SectionHeader>{t('Updates')}</SectionHeader>
            <UpdatesCard />
            <SectionHeader>Pola</SectionHeader>
            <p className="settings-hint">{t('A minimal Chromium browser with spaces, profiles and pinned tabs.')}</p>
          </div>
        ) : null}
        </div>
        </Suspense>
      </div>
    </div>
  )
}
