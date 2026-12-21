import { spawn } from 'node:child_process'

export function spawnDetached(command: string, args: string[]): Promise<boolean> {
  return new Promise((resolve) => {
    let settled = false
    const finish = (ok: boolean): void => {
      if (settled) {
        return
      }
      settled = true
      resolve(ok)
    }
    try {
      const child = spawn(command, args, { detached: true, stdio: 'ignore' })
      child.once('error', () => finish(false))
      child.once('spawn', () => {
        child.unref()
        finish(true)
      })
    } catch {
      finish(false)
    }
  })
}
