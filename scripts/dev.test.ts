import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { loadGoogleEnv } from './dev.mjs'

describe('dev environment', () => {
  const key = `POLA_DEV_TEST_${process.pid}`
  const dirs: string[] = []

  function writeEnv(contents: string): string {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pola-dev-'))
    dirs.push(dir)
    const file = path.join(dir, 'google.env')
    fs.writeFileSync(file, contents)
    return file
  }

  afterEach(() => {
    delete process.env[key]
    for (const dir of dirs.splice(0)) {
      fs.rmSync(dir, { recursive: true, force: true })
    }
  })

  it('loads Google variables from the env file', () => {
    const file = writeEnv(`${key}=from-file\n`)
    loadGoogleEnv(file)
    expect(process.env[key]).toBe('from-file')
  })

  it('keeps variables already set in the environment', () => {
    process.env[key] = 'from-environment'
    const file = writeEnv(`${key}=from-file\n`)
    loadGoogleEnv(file)
    expect(process.env[key]).toBe('from-environment')
  })

  it('ignores a missing env file', () => {
    const file = path.join(os.tmpdir(), `pola-dev-missing-${process.pid}.env`)
    expect(() => loadGoogleEnv(file)).not.toThrow()
  })
})
