import { spawn, spawnSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('electron', () => ({ app: {} }))

import { reopenArgs, runningAppImage } from './app-image'

describe('running AppImage', () => {
  let dir: string

  beforeEach(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pola-app-image-'))
  })

  afterEach(() => {
    fs.rmSync(dir, { recursive: true, force: true })
  })

  it('needs both the AppImage path and the launcher next to the app', () => {
    const execPath = path.join(dir, 'pola')
    expect(runningAppImage(execPath, '/home/me/Pola-x64.AppImage')).toBeNull()
    fs.writeFileSync(path.join(dir, 'AppRun'), '')
    expect(runningAppImage(execPath, '')).toBeNull()
    expect(runningAppImage(execPath, '/home/me/Pola-x64.AppImage')).toEqual({
      file: '/home/me/Pola-x64.AppImage',
      contentsDir: dir
    })
  })

  it.skipIf(process.platform === 'win32')('reopens the file with its arguments only after the app has quit', () => {
    const output = path.join(dir, 'opened')
    const file = path.join(dir, 'My Pola.AppImage')
    fs.writeFileSync(file, `#!/bin/sh\nprintf '%s\\n' "$@" >"${output}"\n`, { mode: 0o755 })
    const running = spawn('sleep', ['30'])
    try {
      const args = reopenArgs(running.pid ?? 0, file, ['https://example.com/a b', '--new-window'])
      spawnSync('/bin/sh', args, { timeout: 600 })
      expect(fs.existsSync(output)).toBe(false)
    } finally {
      running.kill()
    }

    const ended = spawnSync('true')
    spawnSync('/bin/sh', reopenArgs(ended.pid, file, ['https://example.com/a b', '--new-window']), { timeout: 5000 })
    expect(fs.readFileSync(output, 'utf8')).toBe('https://example.com/a b\n--new-window\n')
  })
})
