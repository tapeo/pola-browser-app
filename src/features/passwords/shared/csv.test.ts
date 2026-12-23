import { describe, expect, it } from 'vitest'
import { formatPasswordsCsv, parsePasswordsCsv } from './csv'

describe('password CSV', () => {
  it('round-trips values with commas, quotes and newlines', () => {
    const rows = [
      {
        name: 'example.com',
        url: 'https://example.com',
        username: 'a,b',
        password: 'p"a\nss',
        note: ''
      }
    ]
    const text = formatPasswordsCsv(rows)
    expect(text.startsWith('name,url,username,password,note')).toBe(true)
    expect(parsePasswordsCsv(text)).toEqual(rows)
  })

  it('accepts common header aliases', () => {
    const text = 'title,login_uri,login_username,login_password,notes\nSite,https://site.example,alice,secret,n\n'
    expect(parsePasswordsCsv(text)).toEqual([
      {
        name: 'Site',
        url: 'https://site.example',
        username: 'alice',
        password: 'secret',
        note: 'n'
      }
    ])
  })

  it('skips rows without url or password and rejects unknown files', () => {
    expect(parsePasswordsCsv('foo,bar\n1,2\n')).toEqual([])
    const text = 'name,url,username,password,note\n,https://example.com,alice,,note\n'
    expect(parsePasswordsCsv(text)).toEqual([])
  })
})
