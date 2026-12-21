import { useEffect, useMemo, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { profileLabel } from '@/shared/common/profiles'
import type { Locale } from '@/shared/common/i18n'
import type { ViewState } from '@/shared/common/types'
import { invokeOrThrow } from '@/shared/renderer/pola'
import { currentLocale, t } from '@/shared/renderer/i18n'
import { currentPlatformCopy } from '@/shared/renderer/platform'
import { Button, FormGroup, FormRow, PopUpButton, SectionHeader, Switch, TextField } from '@/shared/renderer/ui/components'
import {
  PAGE_SIZE,
  type HistoryClearRange,
  type HistoryQueryArgs,
  type HistoryQueryResult,
  type HistoryRow
} from '../shared/types'
import './history.css'

function dayKey(timestamp: number): string {
  const date = new Date(timestamp)
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${date.getFullYear()}-${month}-${day}`
}

function dayTitle(timestamp: number, locale: Locale = currentLocale()): string {
  const now = new Date()
  const key = dayKey(timestamp)
  if (key === dayKey(now.getTime())) {
    return t('Today')
  }
  const yesterday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1)
  if (key === dayKey(yesterday.getTime())) {
    return t('Yesterday')
  }
  return new Intl.DateTimeFormat(locale, { weekday: 'long', day: 'numeric', month: 'long' }).format(new Date(timestamp))
}

function hostOf(url: string): string {
  try {
    return new URL(url).hostname.toLowerCase()
  } catch {
    return ''
  }
}

interface DayGroup {
  key: string
  title: string
  rows: HistoryRow[]
}

function groupByDay(rows: HistoryRow[], locale: Locale = currentLocale()): DayGroup[] {
  const groups: DayGroup[] = []
  for (const row of rows) {
    const key = dayKey(row.visitedAt)
    const last = groups[groups.length - 1]
    if (last && last.key === key) {
      last.rows.push(row)
    } else {
      groups.push({ key, title: dayTitle(row.visitedAt, locale), rows: [row] })
    }
  }
  return groups
}

export function HistorySection({ view }: { view: ViewState }) {
  const [profileFilter, setProfileFilter] = useState<string>('all')
  const [search, setSearch] = useState('')
  const [debouncedSearch, setDebouncedSearch] = useState('')
  const [clearRange, setClearRange] = useState<HistoryClearRange>('hour')
  const [rows, setRows] = useState<HistoryRow[]>([])
  const [nextBefore, setNextBefore] = useState<number | null>(null)
  const [error, setError] = useState('')
  const [loadingMore, setLoadingMore] = useState(false)
  const [refreshTick, setRefreshTick] = useState(0)
  const requestIdRef = useRef(0)

  const enabled = view.settings.historyEnabled !== false

  useEffect(() => {
    if (profileFilter === 'all') {
      return
    }
    if (!view.profiles.some((profile) => profile.id === profileFilter)) {
      setProfileFilter('all')
    }
  }, [profileFilter, view.profiles])

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(search.trim())
    }, 200)
    return () => clearTimeout(timer)
  }, [search])

  useEffect(() => {
    let cancelled = false
    const requestId = requestIdRef.current + 1
    requestIdRef.current = requestId
    const load = async () => {
      try {
        const args: HistoryQueryArgs = { limit: PAGE_SIZE }
        if (profileFilter !== 'all') {
          args.profileId = profileFilter
        }
        if (debouncedSearch) {
          args.search = debouncedSearch
        }
        const result = (await invokeOrThrow('history.query', args)) as HistoryQueryResult
        if (!cancelled && requestIdRef.current === requestId) {
          setRows(result.rows)
          setNextBefore(result.nextBefore)
          setError('')
        }
      } catch (caught) {
        if (!cancelled && requestIdRef.current === requestId) {
          setError(caught instanceof Error ? caught.message : String(caught))
        }
      }
    }
    void load()
    return () => {
      cancelled = true
    }
  }, [profileFilter, debouncedSearch, refreshTick])

  useEffect(() => {
    const refresh = (): void => {
      if (document.visibilityState === 'visible') {
        setRefreshTick((tick) => tick + 1)
      }
    }
    window.addEventListener('focus', refresh)
    document.addEventListener('visibilitychange', refresh)
    return () => {
      window.removeEventListener('focus', refresh)
      document.removeEventListener('visibilitychange', refresh)
    }
  }, [])

  const profilesById = useMemo(() => new Map(view.profiles.map((profile) => [profile.id, profile])), [view.profiles])

  const loadMore = async (): Promise<void> => {
    if (nextBefore === null || loadingMore) {
      return
    }
    const requestId = requestIdRef.current
    setLoadingMore(true)
    try {
      const args: HistoryQueryArgs = { limit: PAGE_SIZE, before: nextBefore }
      if (profileFilter !== 'all') {
        args.profileId = profileFilter
      }
      if (debouncedSearch) {
        args.search = debouncedSearch
      }
      const result = (await invokeOrThrow('history.query', args)) as HistoryQueryResult
      if (requestId === requestIdRef.current) {
        setRows((previous) => [...previous, ...result.rows])
        setNextBefore(result.nextBefore)
        setError('')
      }
    } catch (caught) {
      if (requestId === requestIdRef.current) {
        setError(caught instanceof Error ? caught.message : String(caught))
      }
    } finally {
      setLoadingMore(false)
    }
  }

  const removeRow = (id: string): void => {
    void invokeOrThrow('history.delete', { ids: [id] })
      .then(() => setRefreshTick((tick) => tick + 1))
      .catch((caught: unknown) => setError(caught instanceof Error ? caught.message : String(caught)))
  }

  const clearHistory = (): void => {
    const args: { range: HistoryClearRange; profileId?: string } = { range: clearRange }
    if (profileFilter !== 'all') {
      args.profileId = profileFilter
    }
    void invokeOrThrow('history.clear', args)
      .then((result) => {
        if (result === true) {
          setRefreshTick((tick) => tick + 1)
        }
      })
      .catch((caught: unknown) => setError(caught instanceof Error ? caught.message : String(caught)))
  }

  const openRow = (row: HistoryRow): void => {
    void invokeOrThrow('history.open', { url: row.url, profileId: row.profileId }).catch((caught: unknown) =>
      setError(caught instanceof Error ? caught.message : String(caught))
    )
  }

  const toggleEnabled = (next: boolean): void => {
    void invokeOrThrow('shell.updateSettings', { patch: { historyEnabled: next } }).catch((caught: unknown) =>
      setError(caught instanceof Error ? caught.message : String(caught))
    )
  }

  const groups = groupByDay(rows, currentLocale())

  let errorBox: ReactNode = null
  if (error) {
    errorBox = <div className="settings-error">{error}</div>
  }

  let content: ReactNode = null
  if (rows.length === 0) {
    if (debouncedSearch) {
      content = <div className="history-empty">{t('No results for "{query}".', { query: debouncedSearch })}</div>
    } else if (enabled) {
      content = <div className="history-empty">{t('No history yet.')}</div>
    }
  } else {
    content = (
      <>
        {groups.map((group) => (
          <div className="history-group" key={group.key}>
            <SectionHeader>{group.title}</SectionHeader>
            <FormGroup>
              {group.rows.map((row) => {
                const host = hostOf(row.url)
                const title = row.title || host
                const profile = profilesById.get(row.profileId)
                return (
                  <div className="history-row" key={row.id}>
                    <button
                      type="button"
                      className="history-row-main"
                      title={row.url}
                      onClick={() => openRow(row)}
                    >
                      <span className="history-row-icon">
                        {row.favicon ? <img src={row.favicon} alt="" /> : host.charAt(0).toUpperCase()}
                      </span>
                      <span className="history-row-text">
                        <span className="history-row-title">{title}</span>
                        <span className="history-row-host">{host}</span>
                      </span>
                      {profileFilter === 'all' && profile ? (
                        <span className="history-row-profile" title={profile.name}>
                          {profile.emoji}
                        </span>
                      ) : null}
                      <span className="history-row-time">{new Intl.DateTimeFormat(currentLocale(), { hour: '2-digit', minute: '2-digit', hour12: false }).format(new Date(row.visitedAt))}</span>
                    </button>
                    <button
                      type="button"
                      className="history-row-remove"
                      aria-label={t('Remove from history')}
                      title={t('Remove from history')}
                      onClick={() => removeRow(row.id)}
                    >
                      ×
                    </button>
                  </div>
                )
              })}
            </FormGroup>
          </div>
        ))}
        {nextBefore !== null ? (
          <div className="history-more">
            <Button small disabled={loadingMore} onClick={() => void loadMore()}>
              {t('Show more')}
            </Button>
          </div>
        ) : null}
      </>
    )
  }

  return (
    <div className="settings-section">
      <h2>{t('History')}</h2>
      <p className="settings-hint">{t('Pages you visited, per profile, kept only on {device} for 90 days.', { device: currentPlatformCopy().deviceNoun })}</p>
      {errorBox}
      <FormGroup>
        <FormRow label={t('Save history')}>
          <Switch label={t('Save history')} checked={enabled} onChange={toggleEnabled} />
        </FormRow>
        <FormRow label={t('Profile')}>
          <PopUpButton
            aria-label={t('History profile')}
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
        </FormRow>
        <FormRow label={t('Clear history')}>
          <PopUpButton
            aria-label={t('Clear history range')}
            value={clearRange}
            onChange={(event) => setClearRange(event.target.value as HistoryClearRange)}
          >
            <option value="hour">{t('Last hour')}</option>
            <option value="today">{t('Today')}</option>
            <option value="all">{t('All time')}</option>
          </PopUpButton>
          <Button small onClick={clearHistory}>
            {t('Clear…')}
          </Button>
        </FormRow>
      </FormGroup>
      <div className="settings-toolbar history-toolbar">
        <TextField
          aria-label={t('Search history')}
          placeholder={t('Search history')}
          value={search}
          onChange={(event) => setSearch(event.target.value)}
        />
      </div>
      {!enabled ? <div className="history-off">{t("History is off. New pages aren't saved.")}</div> : null}
      {content}
    </div>
  )
}
