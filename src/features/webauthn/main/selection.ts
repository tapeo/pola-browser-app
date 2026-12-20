import type { WebAuthnAccountView } from '@/shared/common/types'

interface RawAccount {
  credentialId?: string | null
  displayName?: string | null
  name?: string | null
}

export function accountViews(accounts: ReadonlyArray<RawAccount>): WebAuthnAccountView[] {
  const views: WebAuthnAccountView[] = []
  for (const account of accounts) {
    const credentialId = account.credentialId ?? ''
    if (!credentialId) {
      continue
    }
    views.push({
      credentialId,
      displayName: account.displayName ?? '',
      name: account.name ?? ''
    })
  }
  return views
}

export function validSelection(accounts: ReadonlyArray<WebAuthnAccountView>, credentialId: string | null): string | null {
  if (!credentialId) {
    return null
  }
  if (!accounts.some((account) => account.credentialId === credentialId)) {
    return null
  }
  return credentialId
}
