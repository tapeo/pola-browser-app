export type ExtensionRowState = 'idle' | 'installing' | 'installed' | 'failed'

export function extensionRowState(
  id: string,
  installedIds: Set<string>,
  pending: Set<string>,
  failed: Set<string>
): ExtensionRowState {
  if (installedIds.has(id)) {
    return 'installed'
  }
  if (pending.has(id)) {
    return 'installing'
  }
  if (failed.has(id)) {
    return 'failed'
  }
  return 'idle'
}
