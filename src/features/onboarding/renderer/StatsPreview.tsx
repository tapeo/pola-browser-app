import type { ReactNode } from 'react'
import { formatDuration, formatVisits } from '@/shared/common/format'
import { currentLocale, t } from '@/shared/renderer/i18n'
import { FormGroup } from '@/shared/renderer/ui/components'
import {
  SAMPLE_SITE_COUNT,
  SAMPLE_TOP_SITES,
  SAMPLE_TOTAL_MS,
  SAMPLE_VISIT_COUNT,
  sampleWeek
} from '../shared/sampleStats'

export function StatsPreview(): ReactNode {
  const week = sampleWeek(new Date())
  let maxDayMs = 0
  for (const day of week) {
    if (day.ms > maxDayMs) {
      maxDayMs = day.ms
    }
  }
  let topMs = 0
  if (SAMPLE_TOP_SITES.length > 0) {
    topMs = SAMPLE_TOP_SITES[0].ms
  }

  return (
    <section className="welcome-stats" aria-label={t('Sample statistics')}>
      <div className="welcome-stats-header">
        <span className="welcome-stats-heading">{t('Statistics')}</span>
        <span className="welcome-stats-range">{t('Last 7 days')}</span>
        <span className="welcome-stats-badge">{t('Sample data')}</span>
      </div>
      <div className="welcome-stats-tiles">
        <div className="welcome-stats-tile">
          <div className="welcome-stats-tile-caption">{t('Time')}</div>
          <div className="welcome-stats-tile-value">{formatDuration(SAMPLE_TOTAL_MS, currentLocale())}</div>
          <div className="welcome-stats-tile-note">{t('About {duration} a day', { duration: formatDuration(SAMPLE_TOTAL_MS / 7, currentLocale()) })}</div>
        </div>
        <div className="welcome-stats-tile">
          <div className="welcome-stats-tile-caption">{t('Sites')}</div>
          <div className="welcome-stats-tile-value">{SAMPLE_SITE_COUNT}</div>
        </div>
        <div className="welcome-stats-tile">
          <div className="welcome-stats-tile-caption">{t('Visits')}</div>
          <div className="welcome-stats-tile-value">{SAMPLE_VISIT_COUNT}</div>
        </div>
      </div>
      <div className="welcome-stats-bars" aria-hidden="true">
        {week.map((day) => {
          let height = '0'
          if (day.ms > 0) {
            let ratio = 0
            if (maxDayMs > 0) {
              ratio = day.ms / maxDayMs
            }
            height = `max(2px, ${ratio * 100}%)`
          }
          let barClass = 'welcome-stats-bar'
          if (day.today) {
            barClass += ' today'
          }
          return (
            <div className="welcome-stats-day" key={day.key}>
              <div className="welcome-stats-bar-track">
                <div className={barClass} style={{ height }} />
              </div>
              <div className="welcome-stats-day-label">{day.label}</div>
            </div>
          )
        })}
      </div>
      <FormGroup>
        {SAMPLE_TOP_SITES.map((site) => {
          let width = '0%'
          if (topMs > 0) {
            width = `${Math.max(0, Math.min(100, (site.ms / topMs) * 100))}%`
          }
          return (
            <div className="welcome-stats-site" key={site.host}>
              <span className="welcome-stats-site-icon">{site.host.charAt(0).toUpperCase()}</span>
              <span className="welcome-stats-site-host">{site.host}</span>
              <span className="welcome-stats-site-track">
                <span className="welcome-stats-site-fill" style={{ width }} />
              </span>
              <span className="welcome-stats-site-time">{formatDuration(site.ms, currentLocale())}</span>
              <span className="welcome-stats-site-visits">{formatVisits(site.visits, currentLocale())}</span>
            </div>
          )
        })}
      </FormGroup>
    </section>
  )
}
