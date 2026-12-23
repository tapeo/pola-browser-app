import { describe, expect, it } from 'vitest'
import { resolveCommand } from './run-command.mjs'

describe('script command resolution', () => {
  it('starts pnpm through the Windows command interpreter, which can run its .cmd shim', () => {
    expect(resolveCommand('pnpm', ['exec', 'electron-builder'], 'win32')).toEqual({
      command: 'cmd.exe',
      args: ['/d', '/c', 'pnpm', 'exec', 'electron-builder']
    })
  })

  it('leaves other commands and other systems unchanged', () => {
    expect(resolveCommand('pnpm', ['build'], 'linux')).toEqual({ command: 'pnpm', args: ['build'] })
    expect(resolveCommand('git', ['status'], 'win32')).toEqual({ command: 'git', args: ['status'] })
  })
})
