import { buildChangelogEntries, formatReleaseMonth, writeChangelogFile } from './release-changelog.mjs'

export declare function formatReleaseMonth(isoDate: string): string
export declare function buildChangelogEntries(options: {
  notesDir: string
  getDate: (version: string) => string
}): {
  version: string
  date: string
  summary: string
  groups: { title: string; items: string[] }[]
  limits: string[]
}[]
export declare function writeChangelogFile(options: {
  notesDir: string
  outputPath: string
  getDate: (version: string) => string
}): ReturnType<typeof buildChangelogEntries>
