import { contextBridge, ipcRenderer } from 'electron'
import type {
  WebAuthnBridgeCancel,
  WebAuthnBridgePerform,
  WebAuthnPerformResult
} from '../shared/contract'
import { WEBAUTHN_CANCEL_CHANNEL, WEBAUTHN_MODE_ARGUMENT, WEBAUTHN_PERFORM_CHANNEL } from '../shared/contract'
import { installWebAuthnShim } from './shim'

interface FeaturePolicyLike {
  allowsFeature(feature: string): boolean
}

interface DocumentPolicyLike {
  permissionsPolicy?: FeaturePolicyLike
  featurePolicy?: FeaturePolicyLike
}

function readModeArgument(): string | null {
  for (const argument of process.argv) {
    if (argument.startsWith(WEBAUTHN_MODE_ARGUMENT)) {
      return argument.slice(WEBAUTHN_MODE_ARGUMENT.length)
    }
  }
  return null
}

function allowsWebAuthnFeature(feature: string): boolean {
  const documentLike = document as unknown as DocumentPolicyLike
  const policy = documentLike.permissionsPolicy ?? documentLike.featurePolicy
  if (!policy) {
    return true
  }
  try {
    return policy.allowsFeature(feature)
  } catch {
    return true
  }
}

if (readModeArgument() === 'native') {
  const perform: WebAuthnBridgePerform = (payload) =>
    ipcRenderer.invoke(WEBAUTHN_PERFORM_CHANNEL, payload) as Promise<WebAuthnPerformResult>
  const cancel: WebAuthnBridgeCancel = (id) => ipcRenderer.invoke(WEBAUTHN_CANCEL_CHANNEL, id) as Promise<void>
  const allowGet = allowsWebAuthnFeature('publickey-credentials-get')
  const allowCreate = allowsWebAuthnFeature('publickey-credentials-create')
  contextBridge.executeInMainWorld({
    func: installWebAuthnShim,
    args: [perform, cancel, allowGet, allowCreate]
  })
}
