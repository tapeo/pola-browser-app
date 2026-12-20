export type UpdaterErrorCode =
  | 'missing_feed_url'
  | 'missing_public_key'
  | 'insecure_url'
  | 'too_many_redirects'
  | 'network'
  | 'http_status'
  | 'unreadable'
  | 'invalid_signature'
  | 'unsupported_feature'
  | 'disk_space'
  | 'size_mismatch'
  | 'hash_mismatch'
  | 'cancelled'
  | 'no_update'
  | 'not_ready'
  | 'install_failed'
  | 'install_timeout'
  | 'no_installer'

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
      return 'The update manifest signature is not valid. The update was not installed.'
    case 'unsupported_feature':
      return 'This update requires a newer version of Pola.'
    case 'disk_space':
      return 'There is not enough free disk space to download the update.'
    case 'size_mismatch':
      return 'The downloaded update size does not match the manifest.'
    case 'hash_mismatch':
      return 'The downloaded update checksum does not match the manifest.'
    case 'cancelled':
      return 'The update download was cancelled.'
    case 'no_update':
      return 'No update is available.'
    case 'not_ready':
      return 'Automatic updates are not available in this build.'
    case 'install_failed':
      return 'Pola could not prepare the update for installation.'
    case 'install_timeout':
      return 'The update took too long to prepare. Try again.'
    case 'no_installer':
      return 'No update is ready to install.'
  }
}

export function isCancelledError(error: unknown): boolean {
  return error instanceof UpdaterError && error.code === 'cancelled'
}
