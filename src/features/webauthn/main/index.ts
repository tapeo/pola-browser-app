import path from 'node:path'
import { app, ipcMain } from 'electron'
import type { Session } from 'electron'
import { z } from 'zod'
import { newId } from '@/shared/common/ids'
import type { WebAuthnAccountView, WebAuthnMode, WebAuthnView } from '@/shared/common/types'
import type { FeatureContext } from '@/shared/main/feature'
import { setWebAuthnMode } from '@/shared/main/web-authn-mode'
import { getMainWindow } from '@/features/shell/main'
import { readEntitlements } from './entitlements'
import { chooseWebAuthnActivation, parseMacOSMajor } from './mode'
import { loadNativeWebAuthnAddon, type NativeWebAuthnAddon } from './native'
import { configureNativeWebAuthn, handleWebAuthnCancel, handleWebAuthnPerform } from './native-handler'
import { accountViews, validSelection } from './selection'
import { WEBAUTHN_CANCEL_CHANNEL, WEBAUTHN_PERFORM_CHANNEL } from '../shared/contract'

interface AccountRequest {
  id: string
  profileId: string
  relyingPartyId: string
  accounts: WebAuthnAccountView[]
  resolve: (credentialId: string | null) => void
}

let ctxRef: FeatureContext | null = null
let mode: WebAuthnMode = 'off'
let current: AccountRequest | null = null
const waiting: AccountRequest[] = []

function viewState(): WebAuthnView {
  const prompt = current
  if (!prompt) {
    return { mode, prompt: null }
  }
  return {
    mode,
    prompt: {
      id: prompt.id,
      relyingPartyId: prompt.relyingPartyId,
      accounts: prompt.accounts.map((account) => ({ ...account }))
    }
  }
}

function pump(): void {
  if (current || waiting.length === 0) {
    return
  }
  const window = getMainWindow()
  if (!window || window.isDestroyed()) {
    const request = waiting.shift()
    request?.resolve(null)
    pump()
    return
  }
  current = waiting.shift() ?? null
  syncSidebarHold()
  ctxRef?.ui.notify()
}

function syncSidebarHold(): void {
  ctxRef?.layout.setSidebarHold('webauthn', current !== null)
}

function finishCurrent(credentialId: string | null): void {
  const request = current
  if (!request) {
    return
  }
  current = null
  syncSidebarHold()
  ctxRef?.ui.notify()
  request.resolve(credentialId)
  pump()
}

function askAccount(profileId: string, relyingPartyId: string, accounts: WebAuthnAccountView[]): Promise<string | null> {
  if (mode !== 'touchID' || accounts.length === 0) {
    return Promise.resolve(null)
  }
  return new Promise((resolve) => {
    waiting.push({
      id: newId('wa'),
      profileId,
      relyingPartyId,
      accounts,
      resolve
    })
    pump()
  })
}

function cancelForProfile(profileId: string): void {
  for (let index = waiting.length - 1; index >= 0; index -= 1) {
    if (waiting[index].profileId === profileId) {
      const [request] = waiting.splice(index, 1)
      request.resolve(null)
    }
  }
  if (current?.profileId === profileId) {
    finishCurrent(null)
  }
}

function attachTouchIDChooser(profileId: string, profileSession: Session): void {
  profileSession.on('select-webauthn-account', (_event, details, callback) => {
    const relyingPartyId = String(details.relyingPartyId ?? '')
    const accounts = accountViews(details.accounts ?? [])
    void (async () => {
      let choice: string | null = null
      try {
        choice = await askAccount(profileId, relyingPartyId, accounts)
      } finally {
        callback(validSelection(accounts, choice))
      }
    })()
  })
}

function resolveMode(): { mode: WebAuthnMode; reason: string; addon: NativeWebAuthnAddon | null; keychainAccessGroup: string | null } {
  const entitlements = readEntitlements(
    process.execPath,
    path.join(app.getPath('userData'), 'webauthn-entitlements.json')
  )
  let addon: NativeWebAuthnAddon | null = null
  let addonFailure: string | null = null
  if (process.platform === 'darwin' && entitlements.browserPasskey) {
    const loaded = loadNativeWebAuthnAddon()
    addon = loaded.addon
    addonFailure = loaded.failure
  }
  const activation = chooseWebAuthnActivation({
    platform: process.platform,
    macOSMajor: parseMacOSMajor(process.getSystemVersion()),
    entitlements,
    addonLoaded: addon !== null,
    addonSupported: addon?.isSupported() ?? false,
    addonFailure
  })
  return {
    mode: activation.mode,
    reason: activation.reason,
    addon,
    keychainAccessGroup: entitlements.keychainAccessGroup
  }
}

export function registerWebAuthn(ctx: FeatureContext): void {
  ctxRef = ctx
  const resolved = resolveMode()
  mode = resolved.mode
  let nativeAddon: NativeWebAuthnAddon | null = null
  if (mode === 'native') {
    nativeAddon = resolved.addon
  }
  setWebAuthnMode(mode, resolved.reason)
  configureNativeWebAuthn(mode, nativeAddon)
  ctx.log(`WebAuthn mode ${mode}: ${resolved.reason}`)
  if (mode === 'touchID' && resolved.keychainAccessGroup && typeof app.configureWebAuthn === 'function') {
    try {
      app.configureWebAuthn({ touchID: { keychainAccessGroup: resolved.keychainAccessGroup } })
    } catch (error) {
      let message = String(error)
      if (error instanceof Error) {
        message = error.message
      }
      ctx.log(`WebAuthn Touch ID not configured: ${message}`)
      mode = 'off'
      setWebAuthnMode(mode, `Touch ID configuration failed: ${message}`)
    }
  }
  ipcMain.handle(WEBAUTHN_PERFORM_CHANNEL, (event, payload: unknown) => handleWebAuthnPerform(event, payload))
  ipcMain.on(WEBAUTHN_CANCEL_CHANNEL, (event, requestId: unknown) => {
    handleWebAuthnCancel(event, requestId)
  })
  ctx.view.register(() => ({ webauthn: viewState() }))
  ctx.commands.register({
    id: 'webauthn.selectAccount',
    title: 'Select passkey account',
    category: 'Passkeys',
    scope: 'any',
    schema: z.object({ promptId: z.string(), credentialId: z.string() }),
    run: (args) => {
      if (!current || current.id !== args.promptId) {
        return false
      }
      finishCurrent(validSelection(current.accounts, args.credentialId))
      return true
    }
  })
  ctx.commands.register({
    id: 'webauthn.cancelAccount',
    title: 'Cancel passkey account selection',
    category: 'Passkeys',
    scope: 'any',
    schema: z.object({ promptId: z.string() }),
    run: (args) => {
      if (!current || current.id !== args.promptId) {
        return false
      }
      finishCurrent(null)
      return true
    }
  })
  ctx.events.on('profile.session-created', (payload) => {
    const data = payload as { profileId: string; session: Session }
    if (mode === 'touchID') {
      attachTouchIDChooser(data.profileId, data.session)
    }
  })
  ctx.events.on('profile.deleted', (payload) => {
    const data = payload as { profileId: string }
    cancelForProfile(data.profileId)
  })
}
