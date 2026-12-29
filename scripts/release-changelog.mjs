import fs from 'node:fs'
import path from 'node:path'

import { compareVersions, parseReleaseNotes } from './release-manifest.mjs'

const LAST_STATIC_VERSION = '1.10.0'
const VERSION_FILE_PATTERN = /^(\d+\.\d+\.\d+)\.md$/

export function formatReleaseMonth(isoDate) {
  return new Intl.DateTimeFormat('en', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(isoDate))
}

function notesVersion(fileName) {
  const match = VERSION_FILE_PATTERN.exec(fileName)
  if (!match) {
    return null
  }
  return match[1]
}

function groupsOf(notes) {
  const groups = notes.groups.filter((group) => group.items.length > 0)
  if (groups.length > 0) {
    return groups
  }
  return [{ title: 'Changes', items: notes.items }]
}

export function buildChangelogEntries({ notesDir, getDate }) {
  const entries = []
  for (const fileName of fs.readdirSync(notesDir).sort()) {
    const version = notesVersion(fileName)
    if (!version || compareVersions(version, LAST_STATIC_VERSION) <= 0) {
      continue
    }
    const notes = parseReleaseNotes(fs.readFileSync(path.join(notesDir, fileName), 'utf8'))
    entries.push({
      version,
      date: formatReleaseMonth(getDate(version)),
      summary: notes.summary,
      groups: groupsOf(notes),
      limits: notes.limits
    })
  }
  entries.sort((left, right) => compareVersions(right.version, left.version))
  return entries
}

export function writeChangelogFile({ notesDir, outputPath, getDate }) {
  const entries = buildChangelogEntries({ notesDir, getDate })
  fs.writeFileSync(outputPath, `${JSON.stringify(entries, null, 2)}\n`)
  return entries
}
