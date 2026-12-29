import type { ReactNode } from 'react'
import type { TabLayout, ViewState } from '@/shared/common/types'
import { invoke } from '@/shared/renderer/pola'
import { t } from '@/shared/renderer/i18n'
import { FormGroup, FormRow, PopUpButton, Switch } from '@/shared/renderer/ui/components'

function tabLayoutFromValue(value: string): TabLayout {
  if (value === 'top') {
    return 'top'
  }
  return 'sidebar'
}

export function ThemeModeRow({ view }: { view: ViewState }): ReactNode {
  const themesView = view.themes
  if (!themesView) {
    return null
  }
  const applied = themesView.themes.find((theme) => theme.id === themesView.resolvedId)
  let tabLayoutValue: TabLayout = 'sidebar'
  if (view.settings.tabLayout === 'top') {
    tabLayoutValue = 'top'
  }
  let customCssSub = t('Lets themes add textures, borders and other styling with CSS. Turn it off if a theme makes Pola hard to use.')
  if (!themesView.customCss) {
    customCssSub = t('Off: themes use only their colors, sizes and fonts.')
    if (applied && applied.hasCss) {
      customCssSub += t(' "{name}" is shown without its CSS.', { name: applied.name })
    }
  }
  return (
    <FormGroup>
      <FormRow label={t('Appearance')} sub={t('Choose when the light and dark themes apply.')}>
        <PopUpButton
          aria-label={t('Appearance')}
          value={themesView.mode}
          onChange={(event) => void invoke('themes.setMode', { mode: event.target.value })}
        >
          <option value="system">{t('Match system')}</option>
          <option value="light">{t('Always light')}</option>
          <option value="dark">{t('Always dark')}</option>
        </PopUpButton>
      </FormRow>
      <FormRow
        label={t('Tab position')}
        sub={t('Show tabs in a bar at the top of the window instead of the sidebar.')}
      >
        <PopUpButton
          aria-label={t('Tab position')}
          value={tabLayoutValue}
          onChange={(event) =>
            void invoke('shell.updateSettings', { patch: { tabLayout: tabLayoutFromValue(event.target.value) } })
          }
        >
          <option value="sidebar">{t('Sidebar')}</option>
          <option value="top">{t('At the top')}</option>
        </PopUpButton>
      </FormRow>
      <FormRow
        label={t('Page frame')}
        sub={t('Sets the page apart from the window edges. Colors and corners follow the theme.')}
      >
        <Switch
          label={t('Page frame')}
          checked={view.settings.framedContent === true}
          onChange={(next) => void invoke('shell.updateSettings', { patch: { framedContent: next } })}
        />
      </FormRow>
      <FormRow label={t('Custom theme CSS')} sub={customCssSub}>
        <Switch
          label={t('Custom theme CSS')}
          checked={themesView.customCss}
          onChange={(next) => void invoke('themes.setCustomCss', { enabled: next })}
        />
      </FormRow>
      <FormRow label={t('Site colors on essentials')} sub={t('The open essential takes the ring colors of its icon.')}>
        <Switch
          label={t('Site colors on essentials')}
          checked={view.settings.essentialsSiteColors === true}
          onChange={(next) => void invoke('shell.updateSettings', { patch: { essentialsSiteColors: next } })}
        />
      </FormRow>
      <FormRow label={t('Launch glow')} sub={t('A soft light appears behind the sidebar when Pola starts.')}>
        <Switch
          label={t('Launch glow')}
          checked={view.settings.launchGlow !== false}
          onChange={(next) => void invoke('shell.updateSettings', { patch: { launchGlow: next } })}
        />
      </FormRow>
    </FormGroup>
  )
}
