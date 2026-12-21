import { useEffect, useState } from 'react'
import type { ReactNode } from 'react'
import { profileLabel } from '@/shared/common/profiles'
import { formatDuration, formatVisits } from '@/shared/common/format'
import type { StatsRange, StatsSummary, ViewState } from '@/shared/common/types'
import { invokeOrThrow } from '@/shared/renderer/pola'
import { currentLocale, t } from '@/shared/renderer/i18n'
import { currentPlatformCopy } from '@/shared/renderer/platform'
import { Button, FormGroup, FormRow, PopUpButton, SectionHeader, Switch } from '@/shared/renderer/ui/components'

function parseDayKey(key: string): Date {
  const parts = key.split('-').map(Number)
  return new Date(parts[0], parts[1] - 1, parts[2])
}

function dayTitle(date: Date, locale = currentLocale()): string {
  return new Intl.DateTimeFormat(locale, { weekday: 'short', day: 'numeric', month: 'short' }).format(date)
}

export function StatisticsSection({ view }: { view: ViewState }) {
  const [range, setRange] = useState<StatsRange>('week')
  const [profileFilter, setProfileFilter] = useState<string>('all')
  const [summary, setSummary] = useState<StatsSummary | null>(null)
  const [error, setError] = useState('')
  const [cleared, setCleared] = useState(false)
  const [refreshTick, setRefreshTick] = useState(0)

  const enabled = view.settings.statisticsEnabled !== false
  const multipleProfiles = view.profiles.length > 1

  useEffect(() => {
    if (profileFilter === 'all') {
      return
    }
    if (!view.profiles.some((profile) => profile.id === profileFilter)) {
      setProfileFilter('all')
    }
  }, [profileFilter, view.profiles])

  useEffect(() => {
    let cancelled = false
    const load = async () => {
      try {
        const args: { range: StatsRange; profileId?: string } = { range }
        if (profileFilter !== 'all') {
          args.profileId = profileFilter
        }
        const result = (await invokeOrThrow('statistics.summary', args)) as StatsSummary
        if (!cancelled) {
          setSummary(result)
          setError('')
        }
      } catch (caught) {
        if (!cancelled) {
          setError(caught instanceof Error ? caught.message : String(caught))
        }
      }
    }
    void load()
    const timer = setInterval(() => {
      if (document.visibilityState === 'visible') {
        void load()
      }
    }, 15000)
    return () => {
      cancelled = true
      clearInterval(timer)
    }
  }, [range, profileFilter, refreshTick])

  useEffect(() => {
    if (!cleared) {
      return
    }
    const timer = setTimeout(() => setCleared(false), 2000)
    return () => clearTimeout(timer)
  }, [cleared])

  const clearStatistics = () => {
    void invokeOrThrow('statistics.clear', profileFilter === 'all' ? {} : { profileId: profileFilter }).then((result) => {
      if (result === true) {
        setCleared(true)
        setRefreshTick((tick) => tick + 1)
      }
    })
  }

  const toggleEnabled = (next: boolean) => {
    void invokeOrThrow('shell.updateSettings', { patch: { statisticsEnabled: next } })
  }

  const hasData = summary !== null && (summary.totalMs > 0 || summary.visits > 0 || summary.top.length > 0)
  const topMs = summary && summary.top.length > 0 ? summary.top[0].ms : 0
  let maxDayMs = 0
  if (summary) {
    for (const day of summary.days) {
      if (day.ms > maxDayMs) {
        maxDayMs = day.ms
      }
    }
  }
  const todayDate = summary && summary.days.length > 0 ? summary.days[summary.days.length - 1].date : ''
  const daysCount = range === 'today' ? 1 : range === 'week' ? 7 : 30
  const averageMs = summary ? summary.totalMs / daysCount : 0

  let errorBox: ReactNode = null
  if (error) {
    errorBox = <div className="settings-error">{error}</div>
  }

  let content: ReactNode = null
  if (summary === null) {
    content = null
  } else if (!hasData) {
    content = (
      <div className="stats-empty">
        <div className="stats-empty-title">{enabled ? t('No activity yet') : t('Statistics are off')}</div>
        <div className="stats-empty-text">
          {enabled ? t('Time shows up here after you spend a little while on a site.') : t('Turn on Record statistics to start counting.')}
        </div>
      </div>
    )
  } else {
    content = (
      <>
        <div className="stats-tiles">
          <div className="stats-tile">
            <div className="stats-tile-caption">{t('Time')}</div>
            <div className="stats-tile-value">{formatDuration(summary.totalMs, currentLocale())}</div>
            {range !== 'today' ? <div className="stats-tile-note">{t('About {duration} a day', { duration: formatDuration(averageMs, currentLocale()) })}</div> : null}
          </div>
          <div className="stats-tile">
            <div className="stats-tile-caption">{t('Sites')}</div>
            <div className="stats-tile-value">{summary.sites}</div>
          </div>
          <div className="stats-tile">
            <div className="stats-tile-caption">{t('Visits')}</div>
            <div className="stats-tile-value">{summary.visits}</div>
          </div>
        </div>
        {range !== 'today' ? (
          <div className={'stats-bars' + (range === 'month' ? ' dense' : '')}>
            {summary.days.map((day) => {
              const date = parseDayKey(day.date)
              let height = '0'
              if (day.ms > 0) {
                const ratio = maxDayMs > 0 ? day.ms / maxDayMs : 0
                height = `max(2px, ${ratio * 100}%)`
              }
              const barClass = 'stats-bar' + (day.date === todayDate ? ' today' : '')
              return (
                <div className="stats-day" key={day.date}>
                  <div className="stats-bar-track">
                    <div className={barClass} style={{ height }} title={`${dayTitle(date)}, ${formatDuration(day.ms, currentLocale())}`} />
                  </div>
                  {range === 'week' ? <div className="stats-day-label">{new Intl.DateTimeFormat(currentLocale(), { weekday: 'narrow' }).format(date)}</div> : null}
                </div>
              )
            })}
          </div>
        ) : null}
        <SectionHeader>{t('Top sites')}</SectionHeader>
        <FormGroup>
          {summary.top.map((site) => {
            let width = '0%'
            if (topMs > 0) {
              width = `${Math.max(0, Math.min(100, (site.ms / topMs) * 100))}%`
            }
            return (
              <div className="stats-site" key={site.host}>
                <span className="stats-site-icon">
                  {site.favicon ? <img src={site.favicon} alt="" /> : site.host.charAt(0).toUpperCase()}
                </span>
                <span className="stats-site-host" title={site.host}>
                  {site.host}
                </span>
                <span className="stats-site-track">
                  <span className="stats-site-fill" style={{ width }} />
                </span>
                <span className="stats-site-time">{formatDuration(site.ms, currentLocale())}</span>
                <span className="stats-site-visits">{formatVisits(site.visits, currentLocale())}</span>
              </div>
            )
          })}
        </FormGroup>
      </>
    )
  }

  let clearControl = <Button small onClick={clearStatistics}>{t('Clear statistics…')}</Button>
  if (cleared) {
    clearControl = <span className="settings-row-value">{t('Cleared')}</span>
  }

  return (
    <div className="settings-section">
      <h2>{t('Statistics')}</h2>
      <p className="settings-hint">
        {t('Time and visits on the sites you open, kept only on {device}.', { device: currentPlatformCopy().deviceNoun })}
      </p>
      <div className="stats-controls">
        <PopUpButton
          aria-label={t('Range')}
          value={range}
          onChange={(event) => setRange(event.target.value as StatsRange)}
        >
          <option value="today">{t('Today')}</option>
          <option value="week">{t('Last 7 days')}</option>
          <option value="month">{t('Last 30 days')}</option>
        </PopUpButton>
        {multipleProfiles ? (
          <PopUpButton
            aria-label={t('Profile')}
            value={profileFilter}
            onChange={(event) => setProfileFilter(event.target.value)}
          >
            <option value="all">{t('All profiles')}</option>
            {view.profiles.map((profile) => (
              <option key={profile.id} value={profile.id}>
                {profileLabel(profile)}
              </option>
            ))}
          </PopUpButton>
        ) : null}
      </div>
      {errorBox}
      {content}
      <FormGroup>
        <FormRow
          label={t('Record statistics')}
          sub={t('Counts the active tab while Pola is in front and you are not away')}
        >
          <Switch label={t('Record statistics')} checked={enabled} onChange={toggleEnabled} />
        </FormRow>
        <FormRow label={t('Saved statistics')}>{clearControl}</FormRow>
      </FormGroup>
    </div>
  )
}
