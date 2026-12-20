import fs from 'node:fs'
import path from 'node:path'
import { app } from 'electron'
import type { Session } from 'electron'
import { lowEntropyClientHintHeaders, type ChromeIdentity } from './identity'

const EXTENSION_NAME = 'Pola Chrome Identity'
const EXTENSION_VERSION = '1.0.0'
const RULESET_ID = 'identity'
const READY_MARKER = 'POLA_IDENTITY_READY'
const SERVICE_WORKER_SOURCE =
  "chrome.declarativeNetRequest.updateEnabledRulesets({ enableRulesetIds: ['identity'] }).catch(() => undefined).then(() => console.log('" + READY_MARKER + "'))\n"
const SECURE_ORIGIN_PATTERN = '^(https://|http://(localhost|127\\.0\\.0\\.1|\\[::1\\])([:/]|$))'
const RESOURCE_TYPES = [
  'main_frame',
  'sub_frame',
  'stylesheet',
  'script',
  'image',
  'font',
  'object',
  'xmlhttprequest',
  'ping',
  'csp_report',
  'media',
  'websocket',
  'webtransport',
  'webbundle',
  'other'
]
const HOST_PERMISSIONS = ['https://*/*', 'http://localhost/*', 'http://127.0.0.1/*', 'http://[::1]/*']

export interface IdentityHeaderRule {
  header: string
  operation: 'set'
  value: string
}

export interface IdentityExtensionRule {
  id: number
  priority: number
  action: {
    type: 'modifyHeaders'
    requestHeaders: IdentityHeaderRule[]
  }
  condition: {
    regexFilter: string
    resourceTypes: string[]
  }
}

export interface IdentityExtensionManifest {
  manifest_version: 3
  name: string
  version: string
  permissions: string[]
  host_permissions: string[]
  background: {
    service_worker: string
  }
  declarative_net_request: {
    rule_resources: {
      id: string
      enabled: boolean
      path: string
    }[]
  }
}

export function identityExtensionDir(): string {
  return path.join(app.getPath('userData'), 'InternalExtensions', 'chrome-identity')
}

export function identityExtensionManifest(): IdentityExtensionManifest {
  return {
    manifest_version: 3,
    name: EXTENSION_NAME,
    version: EXTENSION_VERSION,
    permissions: ['declarativeNetRequest'],
    host_permissions: HOST_PERMISSIONS,
    background: {
      service_worker: 'sw.js'
    },
    declarative_net_request: {
      rule_resources: [
        {
          id: RULESET_ID,
          enabled: true,
          path: 'rules.json'
        }
      ]
    }
  }
}

export function identityExtensionRules(identity: ChromeIdentity): IdentityExtensionRule[] {
  const requestHeaders: IdentityHeaderRule[] = []
  for (const [header, value] of Object.entries(lowEntropyClientHintHeaders(identity))) {
    requestHeaders.push({ header, operation: 'set', value })
  }
  return [
    {
      id: 1,
      priority: 1,
      action: {
        type: 'modifyHeaders',
        requestHeaders
      },
      condition: {
        regexFilter: SECURE_ORIGIN_PATTERN,
        resourceTypes: RESOURCE_TYPES
      }
    }
  ]
}

function writeFileIfChanged(filePath: string, content: string): void {
  if (fs.existsSync(filePath) && fs.readFileSync(filePath, 'utf8') === content) {
    return
  }
  fs.writeFileSync(filePath, content)
}

export function ensureIdentityExtensionFiles(identity: ChromeIdentity): string {
  const dir = identityExtensionDir()
  fs.mkdirSync(dir, { recursive: true })
  writeFileIfChanged(path.join(dir, 'manifest.json'), JSON.stringify(identityExtensionManifest(), null, 2))
  writeFileIfChanged(path.join(dir, 'rules.json'), JSON.stringify(identityExtensionRules(identity), null, 2))
  writeFileIfChanged(path.join(dir, 'sw.js'), SERVICE_WORKER_SOURCE)
  return dir
}

function waitForReadyMarker(profileSession: Session, timeoutMs: number): Promise<boolean> {
  return new Promise((resolve) => {
    let settled = false
    const finish = (ready: boolean): void => {
      if (settled) {
        return
      }
      settled = true
      clearTimeout(timer)
      profileSession.serviceWorkers.off('console-message', onMessage)
      resolve(ready)
    }
    const onMessage = (_event: Electron.Event, details: Electron.MessageDetails): void => {
      if (details.message.includes(READY_MARKER)) {
        finish(true)
      }
    }
    const timer = setTimeout(() => finish(false), timeoutMs)
    profileSession.serviceWorkers.on('console-message', onMessage)
  })
}

async function enableIdentityRuleset(profileSession: Session, extensionId: string): Promise<boolean> {
  const scope = `chrome-extension://${extensionId}/`
  const running = Object.values(profileSession.serviceWorkers.getAllRunning()).some((info) => info.scope === scope)
  if (running) {
    try {
      await profileSession.serviceWorkers.startWorkerForScope(scope)
    } catch {
      // already running
    }
    return true
  }
  const ready = waitForReadyMarker(profileSession, 3000)
  try {
    await profileSession.serviceWorkers.startWorkerForScope(scope)
  } catch {
    // The marker timeout still bounds the wait.
  }
  return ready
}

export interface LoadedIdentityExtension {
  extension: Electron.Extension
  rulesReady: boolean
}

export async function loadIdentityExtension(profileSession: Session, identity: ChromeIdentity): Promise<LoadedIdentityExtension> {
  const dir = ensureIdentityExtensionFiles(identity)
  const existing = profileSession.extensions.getAllExtensions().find((extension) => extension.path === dir)
  if (existing) {
    const rulesReady = await enableIdentityRuleset(profileSession, existing.id)
    return { extension: existing, rulesReady }
  }
  const extension = await profileSession.extensions.loadExtension(dir, { allowFileAccess: true })
  const rulesReady = await enableIdentityRuleset(profileSession, extension.id)
  return { extension, rulesReady }
}
