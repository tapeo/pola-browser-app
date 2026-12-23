export interface CsvPasswordRow {
  name: string
  url: string
  username: string
  password: string
  note: string
}

const HEADER = ['name', 'url', 'username', 'password', 'note']

function escapeField(value: string): string {
  if (/[",\r\n]/.test(value)) {
    return `"${value.replace(/"/g, '""')}"`
  }
  return value
}

export function formatPasswordsCsv(rows: readonly CsvPasswordRow[]): string {
  const lines = [HEADER.join(',')]
  for (const row of rows) {
    lines.push(
      [row.name, row.url, row.username, row.password, row.note].map((field) => escapeField(field)).join(',')
    )
  }
  return `${lines.join('\n')}\n`
}

export function parseCsvRows(text: string): string[][] {
  const input = text.replace(/^\uFEFF/, '')
  const rows: string[][] = []
  let row: string[] = []
  let field = ''
  let inQuotes = false
  let index = 0
  while (index < input.length) {
    const char = input[index]
    if (inQuotes) {
      if (char === '"') {
        if (input[index + 1] === '"') {
          field += '"'
          index += 2
          continue
        }
        inQuotes = false
        index += 1
        continue
      }
      field += char
      index += 1
      continue
    }
    if (char === '"' && field === '') {
      inQuotes = true
      index += 1
      continue
    }
    if (char === ',') {
      row.push(field)
      field = ''
      index += 1
      continue
    }
    if (char === '\n' || char === '\r') {
      row.push(field)
      field = ''
      rows.push(row)
      row = []
      if (char === '\r' && input[index + 1] === '\n') {
        index += 2
      } else {
        index += 1
      }
      continue
    }
    field += char
    index += 1
  }
  if (field !== '' || row.length > 0) {
    row.push(field)
    rows.push(row)
  }
  return rows.filter((line) => line.length > 0 && line.some((cell) => cell.trim() !== ''))
}

const URL_HEADERS = ['url', 'login_uri', 'uri', 'website', 'site', 'web site']
const USERNAME_HEADERS = ['username', 'login_username', 'user', 'login', 'login username']
const PASSWORD_HEADERS = ['password', 'login_password', 'login password']
const NAME_HEADERS = ['name', 'title', 'title / name']
const NOTE_HEADERS = ['note', 'notes', 'notes / comments']

function findColumn(headers: string[], candidates: string[]): number {
  for (const candidate of candidates) {
    const found = headers.indexOf(candidate)
    if (found >= 0) {
      return found
    }
  }
  return -1
}

export function parsePasswordsCsv(text: string): CsvPasswordRow[] {
  const table = parseCsvRows(text)
  if (table.length === 0) {
    return []
  }
  const headers = table[0].map((cell) => cell.trim().toLowerCase())
  const urlIndex = findColumn(headers, URL_HEADERS)
  const usernameIndex = findColumn(headers, USERNAME_HEADERS)
  const passwordIndex = findColumn(headers, PASSWORD_HEADERS)
  if (urlIndex < 0 || usernameIndex < 0 || passwordIndex < 0) {
    return []
  }
  const nameIndex = findColumn(headers, NAME_HEADERS)
  const noteIndex = findColumn(headers, NOTE_HEADERS)
  const rows: CsvPasswordRow[] = []
  for (const line of table.slice(1)) {
    const url = (line[urlIndex] ?? '').trim()
    const password = line[passwordIndex] ?? ''
    if (!url || !password) {
      continue
    }
    let name = ''
    if (nameIndex >= 0) {
      name = line[nameIndex] ?? ''
    }
    let note = ''
    if (noteIndex >= 0) {
      note = line[noteIndex] ?? ''
    }
    rows.push({ name, url, username: line[usernameIndex] ?? '', password, note })
  }
  return rows
}
