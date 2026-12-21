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
      return 'This build has no update feed configured.'
    case 'missing_public_key':
      return 'This build has no update signing key configured.'
    case 'insecure_url':
      return 'The update feed is not served over HTTPS.'
    case 'too_many_redirects':
      return 'The update feed redirected too many times.'
    case 'network':
      return 'Pola could not reach the update server. Check the connection and try again.'
    case 'http_status':
      return `The update server answered ${status ?? 'an error'}. Try again in a moment.`
    case 'unreadable':
      return 'The update server sent an answer Pola could not read.'
    case 'invalid_signature':
      return 'The update information has an invalid signature, so Pola ignored it.'
  }
}
