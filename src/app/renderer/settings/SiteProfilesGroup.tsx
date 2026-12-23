import { profileLabel } from '@/shared/common/profiles'
import type { ViewState } from '@/shared/common/types'
import { t } from '@/shared/renderer/i18n'
import { invokeOrThrow } from '@/shared/renderer/pola'
import { Button, FormGroup, FormRow, PopUpButton } from '@/shared/renderer/ui/components'

interface Props {
  view: ViewState
  run: (action: () => Promise<unknown>) => Promise<void>
}

export function SiteProfilesGroup({ view, run }: Props) {
  const rules = Object.entries(view.siteProfiles).sort(([left], [right]) => left.localeCompare(right))
  if (rules.length === 0) {
    return null
  }
  return (
    <>
      <h3>{t('Assigned sites')}</h3>
      <p className="settings-hint">{t('These sites always open in the chosen profile.')}</p>
      <FormGroup>
        {rules.map(([host, profileId]) => (
          <FormRow key={host} label={host}>
            <PopUpButton
              aria-label={t('Profile for {site}', { site: host })}
              value={profileId}
              onChange={(event) => void run(() => invokeOrThrow('profiles.setSiteProfile', { host, profileId: event.target.value }))}
            >
              {view.profiles.map((profile) => (
                <option key={profile.id} value={profile.id}>
                  {profileLabel(profile)}
                </option>
              ))}
            </PopUpButton>
            <Button small onClick={() => void run(() => invokeOrThrow('profiles.removeSiteProfile', { host }))}>
              {t('Remove')}
            </Button>
          </FormRow>
        ))}
      </FormGroup>
    </>
  )
}
