import { translate, type Locale } from '@/shared/common/i18n'
import { mainLocale } from '@/shared/main/i18n'

export type LicenseServer = 'live' | 'test'
export type FetchLike = (input: string | URL | Request, init?: RequestInit) => Promise<Response>

export type LicenseErrorCode =
  | 'empty_key'
  | 'not_found'
  | 'inactive'
  | 'activation_limit'
  | 'wrong_product'
  | 'server'
  | 'unreadable'
  | 'network'

const LIVE_BASE = 'https://live.dodopayments.com'
const TEST_BASE = 'https://test.dodopayments.com'

export function serverBaseUrl(server: LicenseServer): string {
  return server === 'live' ? LIVE_BASE : TEST_BASE
}

export class LicenseError extends Error {
  readonly code: LicenseErrorCode
  readonly status?: number

  constructor(code: LicenseErrorCode, status?: number) {
    super(messageForError(code, status, mainLocale()))
    this.name = 'LicenseError'
    this.code = code
    this.status = status
  }
}

export function messageForError(code: LicenseErrorCode, status?: number, locale: Locale = 'en'): string {
  switch (code) {
    case 'empty_key':
      return translate(locale, 'Paste the license key from your purchase email.')
    case 'not_found':
      return translate(locale, 'This license key does not exist. Check that you copied all of it from the email.')
    case 'inactive':
      return translate(locale, 'This license key is not active. It may have been refunded or disabled.')
    case 'activation_limit':
      return translate(locale, 'This key is already active on another computer or an earlier installation. Deactivate it there in Settings › License, then try again. If you no longer have access to it, write to info@matteoricupero.it.')
    case 'wrong_product':
      return translate(locale, 'This key belongs to another product, not Pola. Check the key in your Pola purchase email.')
    case 'server':
      return translate(locale, 'The license server answered {status}. Try again in a moment.', { status: status ?? translate(locale, 'an error') })
    case 'unreadable':
      return translate(locale, 'The license server sent an answer Pola could not read.')
    case 'network':
      return translate(locale, 'Pola could not reach the license server. Check the connection and try again.')
  }
}

function requestInit(body: Record<string, string>): RequestInit {
  return {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body)
  }
}

async function send(url: string, body: Record<string, string>, fetchImpl: FetchLike): Promise<Response> {
  try {
    return await fetchImpl(url, requestInit(body))
  } catch {
    throw new LicenseError('network')
  }
}

async function readJson(response: Response): Promise<Record<string, unknown> | null> {
  try {
    const parsed: unknown = await response.json()
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      return parsed as Record<string, unknown>
    }
  } catch {
    // unreadable payload
  }
  return null
}

export interface LicenseActivation {
  instanceId: string
  email: string | null
  productId: string | null
  businessId: string | null
}

function stringValue(value: unknown): string | null {
  return typeof value === 'string' && value.trim() ? value.trim() : null
}

export async function activateLicense(options: {
  server: LicenseServer
  key: string
  deviceName: string
  fetchImpl: FetchLike
}): Promise<LicenseActivation> {
  const key = options.key.trim()
  if (!key) {
    throw new LicenseError('empty_key')
  }
  const response = await send(
    `${serverBaseUrl(options.server)}/licenses/activate`,
    { license_key: key, name: options.deviceName },
    options.fetchImpl
  )
  if (response.status === 403) {
    throw new LicenseError('inactive', response.status)
  }
  if (response.status === 404) {
    throw new LicenseError('not_found', response.status)
  }
  if (response.status === 422) {
    throw new LicenseError('activation_limit', response.status)
  }
  if (response.status !== 200 && response.status !== 201) {
    throw new LicenseError('server', response.status)
  }
  const payload = await readJson(response)
  const instanceId = stringValue(payload?.id)
  if (!instanceId) {
    throw new LicenseError('unreadable')
  }
  const customer = payload?.customer
  const email =
    customer && typeof customer === 'object' && !Array.isArray(customer)
      ? stringValue((customer as Record<string, unknown>).email)
      : stringValue(payload?.email)
  const product = payload?.product
  const productRecord = product && typeof product === 'object' && !Array.isArray(product) ? (product as Record<string, unknown>) : null
  const productId =
    stringValue(productRecord?.product_id) ?? stringValue(payload?.product_id) ?? stringValue(productRecord?.id)
  const businessId = stringValue(payload?.business_id)
  return { instanceId, email, productId, businessId }
}

export async function validateLicense(options: {
  server: LicenseServer
  key: string
  instanceId: string
  fetchImpl: FetchLike
}): Promise<boolean> {
  const response = await send(
    `${serverBaseUrl(options.server)}/licenses/validate`,
    { license_key: options.key, license_key_instance_id: options.instanceId },
    options.fetchImpl
  )
  if (response.status === 404) {
    return false
  }
  if (response.status !== 200) {
    throw new LicenseError('server', response.status)
  }
  const payload = await readJson(response)
  if (typeof payload?.valid !== 'boolean') {
    throw new LicenseError('unreadable')
  }
  return payload.valid
}

export async function deactivateLicense(options: {
  server: LicenseServer
  key: string
  instanceId: string
  fetchImpl: FetchLike
}): Promise<void> {
  const response = await send(
    `${serverBaseUrl(options.server)}/licenses/deactivate`,
    { license_key: options.key, license_key_instance_id: options.instanceId },
    options.fetchImpl
  )
  const alreadyGone = response.status === 403 || response.status === 404
  if ((response.status < 200 || response.status >= 300) && !alreadyGone) {
    throw new LicenseError('server', response.status)
  }
}
