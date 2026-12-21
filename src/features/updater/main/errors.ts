import { t } from '@/shared/main/i18n'

export type UpdaterErrorCode =
  | 'missing_feed_url'
  | 'missing_public_key'
  | 'insecure_url'
  | 'too_many_redirects'
  | 'network'
  | 'http_status'
  | 'unreadable'
  | 'invalid_signature'

export class UpdaterError extends Error {
  readonly code: UpdaterErrorCode
  readonly status?: number

  constructor(code: UpdaterErrorCode, message?: string, status?: number) {
    super(message ?? defaultMessage(code, status))
    this.name = 'UpdaterError'
    this.code = code
    this.status = status
  }
}

function defaultMessage(code: UpdaterErrorCode, status?: number): string {
  switch (code) {
    case 'missing_feed_url':
      return t('This build has no update feed configured.')
    case 'missing_public_key':
      return t('This build has no update signing key configured.')
    case 'insecure_url':
      return t('The update feed is not served over HTTPS.')
    case 'too_many_redirects':
      return t('The update feed redirected too many times.')
    case 'network':
      return t('Pola could not reach the update server. Check the connection and try again.')
    case 'http_status':
      return t('The update server answered {status}. Try again in a moment.', { status: status ?? t('an error') })
    case 'unreadable':
      return t('The update server sent an answer Pola could not read.')
    case 'invalid_signature':
      return t('The update information has an invalid signature, so Pola ignored it.')
  }
}
