export function errorCode(error: unknown): string {
  if (error === null || typeof error !== 'object') {
    return ''
  }
  const code = (error as { code?: unknown }).code
  if (typeof code === 'string') {
    return code
  }
  return ''
}

export function isMissingError(error: unknown): boolean {
  const code = errorCode(error)
  return code === 'ENOENT' || code === 'ENOTDIR'
}

export function isDeniedError(error: unknown): boolean {
  const code = errorCode(error)
  return code === 'EPERM' || code === 'EACCES'
}
