import type { ReactNode } from 'react'
import type { ViewState } from '@/shared/common/types'
import { invoke } from '@/shared/renderer/pola'
import { FormGroup, FormRow, PopUpButton, Switch } from '@/shared/renderer/ui/components'

export function ThemeModeRow({ view }: { view: ViewState }): ReactNode {
  const themesView = view.themes
  if (!themesView) {
    return null
  }
  const applied = themesView.themes.find((theme) => theme.id === themesView.resolvedId)
  let customCssSub = 'Lets themes add textures, borders and other styling with CSS. Turn it off if a theme makes Pola hard to use.'
  if (!themesView.customCss) {
    customCssSub = 'Off: themes use only their colors, sizes and fonts.'
    if (applied && applied.hasCss) {
      customCssSub += ` "${applied.name}" is shown without its CSS.`
    }
  }
  return (
    <FormGroup>
      <FormRow label="Appearance" sub="Choose when the light and dark themes apply.">
        <PopUpButton
          aria-label="Appearance"
          value={themesView.mode}
          onChange={(event) => void invoke('themes.setMode', { mode: event.target.value })}
        >
          <option value="system">Match system</option>
          <option value="light">Always light</option>
          <option value="dark">Always dark</option>
        </PopUpButton>
      </FormRow>
      <FormRow label="Custom theme CSS" sub={customCssSub}>
        <Switch
          label="Custom theme CSS"
          checked={themesView.customCss}
          onChange={(next) => void invoke('themes.setCustomCss', { enabled: next })}
        />
      </FormRow>
    </FormGroup>
  )
}
