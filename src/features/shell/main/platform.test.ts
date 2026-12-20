import { describe, expect, it } from 'vitest'
import { shellWindowDriverFor } from './platform'
import { darwinShellWindowDriver } from './platform.darwin'
import { win32ShellWindowDriver } from './platform.win32'

describe('shell window drivers', () => {
  it('returns macOS chrome options', () => {
    const driver = shellWindowDriverFor('darwin')
    expect(driver).toBe(darwinShellWindowDriver)
    expect(driver.mainWindowChromeOptions().titleBarStyle).toBe('hiddenInset')
    expect(driver.mainWindowChromeOptions().trafficLightPosition).toEqual({ x: 16, y: 15 })
    expect(driver.auxiliaryWindowChromeOptions()).toEqual(driver.mainWindowChromeOptions())
  })

  it('leaves Windows chrome to the win32 driver', () => {
    const driver = shellWindowDriverFor('win32')
    expect(driver).toBe(win32ShellWindowDriver)
    expect(driver.mainWindowChromeOptions()).toEqual({})
    expect(driver.auxiliaryWindowChromeOptions()).toEqual({})
  })
})
