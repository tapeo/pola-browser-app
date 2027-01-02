import { describe, expect, it } from 'vitest'
import { migrateSettingsSlice, settingsSchema } from '@/shared/common/settings'

describe('settings migration', () => {
  it('turns askDownloadLocation true into saveAs', () => {
    const migrated = migrateSettingsSlice(1, {
      searchEngine: 'google',
      customSearchUrl: '',
      downloadDir: '/tmp/Downloads',
      askDownloadLocation: true,
      sidebarWidth: 268
    })
    const parsed = settingsSchema.parse(migrated)
    expect(parsed.downloadPrompt).toBe('saveAs')
    expect(parsed.suggestionsEnabled).toBe(true)
    expect('askDownloadLocation' in parsed).toBe(false)
  })

  it('turns askDownloadLocation false into confirm', () => {
    const migrated = migrateSettingsSlice(1, {
      searchEngine: 'google',
      customSearchUrl: '',
      downloadDir: '/tmp/Downloads',
      askDownloadLocation: false,
      sidebarWidth: 268
    })
    const parsed = settingsSchema.parse(migrated)
    expect(parsed.downloadPrompt).toBe('confirm')
  })

  it('adds suggestionsEnabled to version 2 settings', () => {
    const migrated = migrateSettingsSlice(2, {
      searchEngine: 'google',
      customSearchUrl: '',
      downloadDir: '/tmp/Downloads',
      downloadPrompt: 'confirm',
      sidebarWidth: 268
    }) as Record<string, unknown>
    expect(migrated.suggestionsEnabled).toBe(true)
  })

  it('keeps an explicit suggestionsEnabled false', () => {
    const migrated = migrateSettingsSlice(2, {
      searchEngine: 'google',
      customSearchUrl: '',
      downloadDir: '/tmp/Downloads',
      downloadPrompt: 'confirm',
      sidebarWidth: 268,
      suggestionsEnabled: false
    }) as Record<string, unknown>
    expect(migrated.suggestionsEnabled).toBe(false)
  })

  it('adds statisticsEnabled to version 3 settings', () => {
    const migrated = migrateSettingsSlice(3, {
      searchEngine: 'google',
      customSearchUrl: '',
      downloadDir: '/tmp/Downloads',
      downloadPrompt: 'confirm',
      sidebarWidth: 268,
      suggestionsEnabled: true
    }) as Record<string, unknown>
    expect(migrated.statisticsEnabled).toBe(true)
    const parsed = settingsSchema.parse(migrated)
    expect(parsed.statisticsEnabled).toBe(true)
  })

  it('keeps an explicit statisticsEnabled false', () => {
    const migrated = migrateSettingsSlice(3, {
      searchEngine: 'google',
      customSearchUrl: '',
      downloadDir: '/tmp/Downloads',
      downloadPrompt: 'confirm',
      sidebarWidth: 268,
      suggestionsEnabled: true,
      statisticsEnabled: false
    }) as Record<string, unknown>
    expect(migrated.statisticsEnabled).toBe(false)
  })

  it('adds historyEnabled to version 4 settings', () => {
    const migrated = migrateSettingsSlice(4, {
      searchEngine: 'google',
      customSearchUrl: '',
      downloadDir: '/tmp/Downloads',
      downloadPrompt: 'confirm',
      sidebarWidth: 268,
      suggestionsEnabled: true,
      statisticsEnabled: true
    }) as Record<string, unknown>
    expect(migrated.historyEnabled).toBe(true)
    const parsed = settingsSchema.parse(migrated)
    expect(parsed.historyEnabled).toBe(true)
    expect(parsed.language).toBe('system')
  })

  it('keeps an explicit historyEnabled false', () => {
    const migrated = migrateSettingsSlice(4, {
      searchEngine: 'google',
      customSearchUrl: '',
      downloadDir: '/tmp/Downloads',
      downloadPrompt: 'confirm',
      sidebarWidth: 268,
      suggestionsEnabled: true,
      statisticsEnabled: true,
      historyEnabled: false
    }) as Record<string, unknown>
    expect(migrated.historyEnabled).toBe(false)
  })

  it('adds sidebarVisible to version 5 settings', () => {
    const migrated = migrateSettingsSlice(5, {
      searchEngine: 'google',
      customSearchUrl: '',
      downloadDir: '/tmp/Downloads',
      downloadPrompt: 'confirm',
      sidebarWidth: 268,
      suggestionsEnabled: true,
      statisticsEnabled: true,
      historyEnabled: true
    }) as Record<string, unknown>
    expect(migrated.sidebarVisible).toBe(true)
  })

  it('keeps an explicit sidebarVisible false', () => {
    const migrated = migrateSettingsSlice(5, {
      searchEngine: 'google',
      customSearchUrl: '',
      downloadDir: '/tmp/Downloads',
      downloadPrompt: 'confirm',
      sidebarWidth: 268,
      sidebarVisible: false,
      suggestionsEnabled: true,
      statisticsEnabled: true,
      historyEnabled: true
    }) as Record<string, unknown>
    expect(migrated.sidebarVisible).toBe(false)
  })


  it('adds language system to version 6 settings', () => {
    const migrated = migrateSettingsSlice(6, {
      searchEngine: 'google',
      customSearchUrl: '',
      downloadDir: '/tmp/Downloads',
      downloadPrompt: 'confirm',
      sidebarWidth: 268,
      sidebarVisible: true,
      suggestionsEnabled: true,
      statisticsEnabled: true,
      historyEnabled: true
    }) as Record<string, unknown>
    expect(migrated.language).toBe('system')
  })

  it('keeps an explicit language setting', () => {
    const migrated = migrateSettingsSlice(6, {
      searchEngine: 'google',
      customSearchUrl: '',
      downloadDir: '/tmp/Downloads',
      downloadPrompt: 'confirm',
      sidebarWidth: 268,
      sidebarVisible: true,
      suggestionsEnabled: true,
      statisticsEnabled: true,
      historyEnabled: true,
      language: 'it'
    }) as Record<string, unknown>
    expect(migrated.language).toBe('it')
  })

  it('takes version 1 settings through every migration', () => {
    const migrated = migrateSettingsSlice(1, {
      searchEngine: 'google',
      customSearchUrl: '',
      downloadDir: '/tmp/Downloads',
      askDownloadLocation: false,
      sidebarWidth: 268
    })
    const parsed = settingsSchema.parse(migrated)
    expect(parsed.sidebarVisible).toBe(true)
    expect(parsed.historyEnabled).toBe(true)
    expect(parsed.language).toBe('system')
  })

  it('accepts settings saved before the optional appearance switches', () => {
    const parsed = settingsSchema.parse(migrateSettingsSlice(1, { searchEngine: 'google', customSearchUrl: '', downloadDir: '', sidebarWidth: 268 }))
    expect(parsed.essentialsSiteColors).toBeUndefined()
    expect(parsed.launchGlow).toBeUndefined()
    expect(settingsSchema.parse({ ...parsed, essentialsSiteColors: true, launchGlow: false })).toMatchObject({
      essentialsSiteColors: true,
      launchGlow: false
    })
  })

  it('lets the shared window tabs setting be missing or explicit', () => {
    const parsed = settingsSchema.parse(migrateSettingsSlice(1, { searchEngine: 'google', customSearchUrl: '', downloadDir: '', sidebarWidth: 268 }))
    expect(parsed.sharedWindowTabs).toBeUndefined()
    expect(settingsSchema.parse({ ...parsed, sharedWindowTabs: true }).sharedWindowTabs).toBe(true)
    expect(settingsSchema.parse({ ...parsed, sharedWindowTabs: false }).sharedWindowTabs).toBe(false)
  })
})
