import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { LINUX_DESKTOP_FILE, installDesktopEntry, pointDesktopEntryTo, refreshDesktopEntry } from './desktop-entry.linux'

const BUNDLED = `[Desktop Entry]
Name=Pola
Exec=AppRun %U
Icon=pola
MimeType=x-scheme-handler/http;x-scheme-handler/https;
Actions=NewWindow;

[Desktop Action NewWindow]
Name=New window
Exec=pola --new-window
`

describe('AppImage desktop entry', () => {
  let dir: string
  let contentsDir: string
  let dataHome: string
  let entry: string

  beforeEach(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pola-desktop-entry-'))
    contentsDir = path.join(dir, 'contents')
    dataHome = path.join(dir, 'data')
    entry = path.join(dataHome, 'applications', LINUX_DESKTOP_FILE)
    const iconDir = path.join(contentsDir, 'usr', 'share', 'icons', 'hicolor', '512x512', 'apps')
    fs.mkdirSync(iconDir, { recursive: true })
    fs.writeFileSync(path.join(iconDir, 'pola.png'), 'icon')
    fs.writeFileSync(path.join(contentsDir, LINUX_DESKTOP_FILE), BUNDLED)
  })

  afterEach(() => {
    fs.rmSync(dir, { recursive: true, force: true })
  })

  it('opens the AppImage from the entry and from its actions', () => {
    const result = pointDesktopEntryTo(BUNDLED, '/home/me/My Apps/Pola-x64.AppImage')
    expect(result).toContain('Exec="/home/me/My Apps/Pola-x64.AppImage" %U\n')
    expect(result).toContain('Exec="/home/me/My Apps/Pola-x64.AppImage" --new-window\n')
    expect(result).toContain('Icon=pola\n')
  })

  it('escapes the characters that desktop entries treat specially', () => {
    expect(pointDesktopEntryTo('Exec=AppRun %U', '/a/100%$HOME')).toBe('Exec="/a/100%%\\\\$HOME" %U')
  })

  it('installs the entry with its icon and follows the file when it moves', () => {
    installDesktopEntry({ file: '/home/me/Pola-x64.AppImage', contentsDir }, dataHome)
    expect(fs.readFileSync(entry, 'utf8')).toContain('Exec="/home/me/Pola-x64.AppImage" %U')
    expect(fs.readFileSync(path.join(dataHome, 'icons/hicolor/512x512/apps/pola.png'), 'utf8')).toBe('icon')

    refreshDesktopEntry({ file: '/opt/Pola-x64.AppImage', contentsDir }, dataHome)
    expect(fs.readFileSync(entry, 'utf8')).toContain('Exec="/opt/Pola-x64.AppImage" %U')
  })

  it('does not add an entry at launch', () => {
    refreshDesktopEntry({ file: '/home/me/Pola-x64.AppImage', contentsDir }, dataHome)
    expect(fs.existsSync(entry)).toBe(false)
  })
})
