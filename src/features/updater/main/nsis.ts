import { t } from '@/shared/main/i18n'
import fs from 'node:fs'
import { execFile, spawn } from 'node:child_process'
import { app } from 'electron'
import { UpdaterError } from './errors'
import type { UpdateInstaller } from './squirrel'

export const NSIS_SILENT_UPDATE_ARGS = ['/S', '--updated', '--force-run'] as const

export interface AuthenticodeResult {
  valid: boolean
  status: string
  thumbprint: string | null
  subject: string | null
}

export type PowerShellExec = (
  filePath: string
) => Promise<{ ok: boolean; stdout: string }>

function defaultPowerShellExec(filePath: string): Promise<{ ok: boolean; stdout: string }> {
  const command =
    '$sig = Get-AuthenticodeSignature -LiteralPath $env:POLA_VERIFY_TARGET; ' +
    '[PSCustomObject]@{ status = $sig.Status.ToString(); thumbprint = if ($sig.SignerCertificate) { $sig.SignerCertificate.Thumbprint } else { $null }; subject = if ($sig.SignerCertificate) { $sig.SignerCertificate.Subject } else { $null } } | ConvertTo-Json -Compress'
  return new Promise((resolve) => {
    execFile(
      'powershell.exe',
      ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', command],
      {
        timeout: 10000,
        windowsHide: true,
        env: { ...process.env, POLA_VERIFY_TARGET: filePath }
      },
      (error, stdout) => {
        if (error) {
          resolve({ ok: false, stdout: '' })
          return
        }
        resolve({ ok: true, stdout: String(stdout ?? '') })
      }
    )
  })
}

export function parseAuthenticodeOutput(stdout: string): AuthenticodeResult {
  const trimmed = stdout.trim()
  if (!trimmed) {
    return { valid: false, status: 'Unknown', thumbprint: null, subject: null }
  }
  try {
    const parsed = JSON.parse(trimmed) as {
      status?: unknown
      thumbprint?: unknown
      subject?: unknown
    }
    const status = typeof parsed.status === 'string' ? parsed.status : 'Unknown'
    const thumbprint =
      typeof parsed.thumbprint === 'string' && parsed.thumbprint.trim()
        ? parsed.thumbprint.trim().toUpperCase()
        : null
    const subject =
      typeof parsed.subject === 'string' && parsed.subject.trim()
        ? parsed.subject.trim()
        : null
    return {
      valid: status === 'Valid' && thumbprint !== null,
      status,
      thumbprint,
      subject
    }
  } catch {
    return { valid: false, status: 'Unknown', thumbprint: null, subject: null }
  }
}

export async function verifyAuthenticodeSignature(
  filePath: string,
  execImpl: PowerShellExec = defaultPowerShellExec
): Promise<AuthenticodeResult> {
  if (!filePath) {
    return { valid: false, status: 'Missing', thumbprint: null, subject: null }
  }
  const result = await execImpl(filePath)
  if (!result.ok) {
    return { valid: false, status: 'Unavailable', thumbprint: null, subject: null }
  }
  return parseAuthenticodeOutput(result.stdout)
}

export interface NsisInstallerDeps {
  verifySignature(filePath: string): Promise<AuthenticodeResult>
  currentExecutablePath(): string
  fileExistsAndNonEmpty(filePath: string): boolean
  spawnInstaller(filePath: string, args: string[]): void
  quitApp(): void
}

function defaultFileExistsAndNonEmpty(filePath: string): boolean {
  try {
    const stat = fs.statSync(filePath)
    return stat.isFile() && stat.size > 0
  } catch {
    return false
  }
}

function defaultSpawnInstaller(filePath: string, args: string[]): void {
  const child = spawn(filePath, args, {
    detached: true,
    stdio: 'ignore',
    windowsHide: true
  })
  child.unref()
}

function defaultDeps(): NsisInstallerDeps {
  return {
    verifySignature: (filePath) => verifyAuthenticodeSignature(filePath),
    currentExecutablePath: () => process.execPath,
    fileExistsAndNonEmpty: defaultFileExistsAndNonEmpty,
    spawnInstaller: defaultSpawnInstaller,
    quitApp: () => app.quit()
  }
}

export function createNsisInstaller(deps: NsisInstallerDeps = defaultDeps()): UpdateInstaller {
  let stagedInstallerPath: string | null = null

  return {
    install: async (installerPath: string): Promise<void> => {
      stagedInstallerPath = null
      if (!deps.fileExistsAndNonEmpty(installerPath)) {
        throw new UpdaterError('install_failed', t('The downloaded installer file is missing or empty.'))
      }
      const installerSig = await deps.verifySignature(installerPath)
      if (!installerSig.valid) {
        throw new UpdaterError(
          'invalid_signature',
          t('The Windows installer signature is not valid. The update was not installed.')
        )
      }
      const currentSig = await deps.verifySignature(deps.currentExecutablePath())
      if (currentSig.valid && currentSig.thumbprint && installerSig.thumbprint !== currentSig.thumbprint) {
        throw new UpdaterError(
          'invalid_signature',
          t('The Windows installer publisher does not match this build of Pola. The update was not installed.')
        )
      }
      stagedInstallerPath = installerPath
    },
    quitAndInstall: (): void => {
      if (!stagedInstallerPath) {
        throw new UpdaterError('no_installer')
      }
      const installerPath = stagedInstallerPath
      stagedInstallerPath = null
      deps.spawnInstaller(installerPath, [...NSIS_SILENT_UPDATE_ARGS])
      deps.quitApp()
    }
  }
}
