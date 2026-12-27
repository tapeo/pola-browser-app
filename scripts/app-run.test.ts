import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { spawnSync, type SpawnSyncReturns } from 'node:child_process'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

const LAUNCHER = path.resolve(__dirname, '..', 'resources', 'AppRun')
const RESTRICTION = 'sys/kernel/apparmor_restrict_unprivileged_userns'
const LABEL = 'self/attr/apparmor/current'

describe.skipIf(process.platform === 'win32')('AppImage launcher', () => {
  let dir: string
  let appImage: string

  function write(relativePath: string, contents: string): string {
    const file = path.join(dir, relativePath)
    fs.mkdirSync(path.dirname(file), { recursive: true })
    fs.writeFileSync(file, contents, { mode: 0o755 })
    return file
  }

  function command(name: string, script: string): void {
    write(`bin/${name}`, `#!/bin/sh\n${script}\n`)
  }

  function read(relativePath: string): string {
    return fs.readFileSync(path.join(dir, relativePath), 'utf8')
  }

  function launch(env: Record<string, string> = {}, args: string[] = []): SpawnSyncReturns<string> {
    return spawnSync(path.join(dir, 'app/AppRun'), args, {
      encoding: 'utf8',
      env: { PATH: `${dir}/bin:/usr/bin:/bin`, LANG: 'C', APPIMAGE: appImage, ...env }
    })
  }

  beforeEach(() => {
    dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'pola-app-run-')))
    const launcher = fs
      .readFileSync(LAUNCHER, 'utf8')
      .replace('proc_dir=/proc', `proc_dir='${dir}/proc'`)
      .replace('profile_file=/etc/apparmor.d/pola-appimage', `profile_file='${dir}/profile'`)
    write('app/AppRun', launcher)
    write('app/pola', '#!/bin/sh\nprintf \'started\\n\'\nprintf \'%s\\n\' "$@"\n')
    appImage = write('My [Apps]/Pola.AppImage', `#!/bin/sh\nprintf 'pola-appimage (unconfined)' >'${dir}/proc/${LABEL}'\nexec '${dir}/app/AppRun' "$@"\n`)
    fs.mkdirSync(path.join(dir, 'proc/self/attr/apparmor'), { recursive: true })
    command('pkexec', 'exec "$@"')
    command('apparmor_parser', `echo "$@" >>'${dir}/parser'`)
  })

  afterEach(() => {
    fs.rmSync(dir, { recursive: true, force: true })
  })

  it('starts Pola at once when the system allows the sandbox', () => {
    for (const restriction of [null, '0\n']) {
      if (restriction) {
        write(`proc/${RESTRICTION}`, restriction)
      }
      const result = launch({}, ['https://example.com/a b'])
      expect(result.stdout).toBe('started\nhttps://example.com/a b\n')
      expect(fs.existsSync(path.join(dir, 'profile'))).toBe(false)
    }
  })

  it('adds the profile for its own path once, then starts Pola with the same arguments', () => {
    write(`proc/${RESTRICTION}`, '1\n')
    write(`proc/${LABEL}`, 'unconfined\n')
    const first = launch({}, ['https://example.com/a b'])
    expect(first.stdout).toBe('started\nhttps://example.com/a b\n')
    expect(first.stderr).toContain('administrator password')
    expect(read('profile')).toContain(`profile pola-appimage "${dir}/My \\[Apps\\]/Pola.AppImage" flags=(default_allow) {\n  userns,`)

    const second = launch()
    expect(second.stdout).toContain('started')
    expect(read('parser')).toBe(`--replace ${dir}/profile\n`)
  })

  it('warns and still starts Pola when the profile is refused or cannot be loaded', () => {
    write(`proc/${RESTRICTION}`, '1\n')
    command('pkexec', 'exit 126')
    const refused = launch({}, ['https://example.com/a b'])
    expect(refused.stdout).toBe('started\nhttps://example.com/a b\n')
    expect(refused.stderr).toContain('The security profile was not added')

    command('pkexec', 'exec "$@"')
    command('apparmor_parser', 'exit 1')
    const failed = launch({}, ['https://example.com/a b'])
    expect(failed.stdout).toBe('started\nhttps://example.com/a b\n')
    expect(failed.stderr).toContain('The security profile was not added')
    expect(fs.existsSync(path.join(dir, 'profile'))).toBe(false)
  })

  it('starts instead of asking forever when the profile does not take effect', () => {
    write(`proc/${RESTRICTION}`, '1\n')
    fs.writeFileSync(appImage, `#!/bin/sh\nexec '${dir}/app/AppRun' "$@"\n`)
    expect(launch({}, ['https://example.com']).stdout).toBe('started\nhttps://example.com\n')
    expect(read('parser')).toBe(`--replace ${dir}/profile\n`)
  })

  it('asks again only for another file when the profile is installed but not active', () => {
    write(`proc/${RESTRICTION}`, '1\n')
    launch()
    write(`proc/${LABEL}`, 'unconfined\n')
    command('pkexec', `echo asked >>'${dir}/asked'\nexit 126`)
    const same = launch({}, ['https://example.com'])
    expect(same).toMatchObject({ stdout: 'started\nhttps://example.com\n', stderr: '' })
    expect(fs.existsSync(path.join(dir, 'asked'))).toBe(false)

    launch({ APPIMAGE: path.join(dir, 'Moved.AppImage') })
    expect(read('asked')).toBe('asked\n')
  })

  it('asks in a window before the password and warns in one after Cancel', () => {
    write(`proc/${RESTRICTION}`, '1\n')
    command('zenity', `printf '%s\\n' "$1" >>'${dir}/dialogs'\n[ "$1" != --question ]`)
    const result = launch({ DISPLAY: ':0' }, ['https://example.com'])
    expect(result.stdout).toBe('started\nhttps://example.com\n')
    expect(read('dialogs')).toBe('--question\n--warning\n')
    expect(fs.existsSync(path.join(dir, 'profile'))).toBe(false)
  })

  it('warns without user namespaces, in the language of the system, and still starts', () => {
    write('proc/sys/kernel/unprivileged_userns_clone', '0\n')
    const result = launch({ LANG: 'it_IT.UTF-8' }, ['https://example.com'])
    expect(result.stdout).toBe('started\nhttps://example.com\n')
    expect(result.stderr).toContain('Pola proverà ad avviarsi')
  })
})
