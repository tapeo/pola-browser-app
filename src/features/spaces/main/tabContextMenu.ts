import { t } from '@/shared/main/i18n'

export type TabPlacementKind = 'essential' | 'pinned' | 'regular'

export interface TabMenuProfile {
  id: string
  name: string
}

export interface TabMenuSpace {
  id: string
  label: string
}

export interface TabMenuInput {
  tabId: string
  kind: TabPlacementKind
  privateTab?: boolean
  privateTabCount?: number
  muted: boolean
  hasAudio: boolean
  canPictureInPicture: boolean
  loaded: boolean
  canResetPinnedUrl: boolean
  canSetPinnedUrl: boolean
  canEditPinnedUrl: boolean
  canReloadIcon: boolean
  canOpenSiteSettings: boolean
  inOtherWindow?: boolean
  profiles: TabMenuProfile[]
  currentProfileId: string | null
  siteName?: string
  siteProfileId?: string | null
  otherSpaces: TabMenuSpace[]
}

export interface TabMenuSeparator {
  type: 'separator'
}

export interface TabMenuCommand {
  type: 'command'
  label: string
  enabled: boolean
  commandId: string
  args: Record<string, string>
}

export interface TabMenuRadio {
  type: 'radio'
  label: string
  checked: boolean
  commandId: string
  args: Record<string, string>
}

export interface TabMenuCheckbox {
  type: 'checkbox'
  label: string
  checked: boolean
  commandId: string
  args: Record<string, string>
}

export interface TabMenuSubmenu {
  type: 'submenu'
  label: string
  enabled: boolean
  items: TabMenuItem[]
}

export interface TabMenuNewFolder {
  type: 'newFolder'
  label: string
}

export type TabMenuItem =
  | TabMenuSeparator
  | TabMenuCommand
  | TabMenuRadio
  | TabMenuCheckbox
  | TabMenuSubmenu
  | TabMenuNewFolder

function muteLabel(muted: boolean): string {
  if (muted) {
    return t('Unmute tab')
  }
  return t('Mute tab')
}

function pinnedUrlGroup(input: TabMenuInput): TabMenuItem[] {
  if (input.privateTab || input.kind === 'regular') {
    return []
  }
  return [
    {
      type: 'command',
      label: t('Reset to pinned URL'),
      enabled: input.canResetPinnedUrl,
      commandId: 'tabs.restorePinnedUrl',
      args: { tabId: input.tabId }
    },
    {
      type: 'command',
      label: t('Use current page as pinned URL'),
      enabled: input.canSetPinnedUrl,
      commandId: 'tabs.setPinnedUrl',
      args: { tabId: input.tabId }
    },
    {
      type: 'command',
      label: t('Edit pinned URL…'),
      enabled: input.canEditPinnedUrl,
      commandId: 'navigation.editPinnedUrl',
      args: { tabId: input.tabId }
    }
  ]
}

function profileSubmenu(input: TabMenuInput): TabMenuSubmenu {
  const items = input.profiles.map((profile): TabMenuRadio => ({
    type: 'radio',
    label: profile.name,
    checked: profile.id === input.currentProfileId,
    commandId: 'tabs.openInProfile',
    args: { tabId: input.tabId, profileId: profile.id }
  }))
  return { type: 'submenu', label: t('Change profile'), enabled: true, items }
}

function siteProfileSubmenu(input: TabMenuInput): TabMenuSubmenu | null {
  const host = input.siteName
  if (!host || (input.profiles.length < 2 && !input.siteProfileId)) {
    return null
  }
  const none: TabMenuRadio = {
    type: 'radio',
    label: t('No rule'),
    checked: !input.siteProfileId,
    commandId: 'profiles.removeSiteProfile',
    args: { host }
  }
  const choices = input.profiles.map((profile): TabMenuRadio => ({
    type: 'radio',
    label: profile.name,
    checked: profile.id === input.siteProfileId,
    commandId: 'tabs.openSiteInProfile',
    args: { tabId: input.tabId, profileId: profile.id }
  }))
  return { type: 'submenu', label: t('Always open {site} in', { site: host }), enabled: true, items: [none, ...choices] }
}

function privateItem(input: TabMenuInput): TabMenuItem | null {
  if (input.privateTab) {
    if (input.kind !== 'regular') {
      return null
    }
    return {
      type: 'checkbox',
      label: t('Private tab'),
      checked: true,
      commandId: 'tabs.setPrivate',
      args: { tabId: input.tabId, private: 'false' }
    }
  }
  if (input.kind === 'regular') {
    return {
      type: 'checkbox',
      label: t('Private tab'),
      checked: false,
      commandId: 'tabs.setPrivate',
      args: { tabId: input.tabId, private: 'true' }
    }
  }
  return {
    type: 'command',
    label: t('Open in a private tab'),
    enabled: true,
    commandId: 'tabs.openInPrivateTab',
    args: { tabId: input.tabId }
  }
}

function tabGroup(input: TabMenuInput): TabMenuItem[] {
  const items: TabMenuItem[] = []
  if (input.hasAudio) {
    items.push({
      type: 'command',
      label: muteLabel(input.muted),
      enabled: true,
      commandId: 'media.muteToggle',
      args: { tabId: input.tabId }
    })
  }
  if (input.canPictureInPicture) {
    items.push({
      type: 'command',
      label: t('Picture-in-Picture'),
      enabled: true,
      commandId: 'media.pip',
      args: { tabId: input.tabId }
    })
  }
  if (!input.privateTab) {
    items.push(profileSubmenu(input))
    const siteSubmenu = siteProfileSubmenu(input)
    if (siteSubmenu) {
      items.push(siteSubmenu)
    }
  }
  const privateEntry = privateItem(input)
  if (privateEntry) {
    items.push(privateEntry)
  }
  items.push({
    type: 'command',
    label: t('Reload icon'),
    enabled: input.canReloadIcon,
    commandId: 'tabs.reloadIcon',
    args: { tabId: input.tabId }
  })
  return items
}

function windowGroup(input: TabMenuInput): TabMenuItem[] {
  if (input.privateTab) {
    return []
  }
  const items: TabMenuItem[] = []
  if (input.inOtherWindow === true) {
    items.push({
      type: 'command',
      label: t('Show in this window'),
      enabled: true,
      commandId: 'tabs.showInWindow',
      args: { tabId: input.tabId }
    })
  }
  items.push({
    type: 'command',
    label: t('Open in new window'),
    enabled: true,
    commandId: 'tabs.openInNewWindow',
    args: { tabId: input.tabId }
  })
  return items
}

function siteGroup(input: TabMenuInput): TabMenuItem[] {
  return [
    {
      type: 'command',
      label: t('Site settings…'),
      enabled: input.canOpenSiteSettings,
      commandId: 'siteSettings.open',
      args: { tabId: input.tabId }
    }
  ]
}

function moveToSpaceSubmenu(input: TabMenuInput): TabMenuSubmenu {
  const items = input.otherSpaces.map((space): TabMenuCommand => ({
    type: 'command',
    label: space.label,
    enabled: true,
    commandId: 'tabs.moveToSpace',
    args: { tabId: input.tabId, spaceId: space.id }
  }))
  return { type: 'submenu', label: t('Move to space'), enabled: items.length > 0, items }
}

function placementGroup(input: TabMenuInput): TabMenuItem[] {
  if (input.privateTab) {
    return []
  }
  if (input.kind === 'essential') {
    return [
      {
        type: 'command',
        label: t('Pin to space'),
        enabled: true,
        commandId: 'tabs.pinToSpace',
        args: { tabId: input.tabId }
      },
      {
        type: 'command',
        label: t('Remove from essentials'),
        enabled: true,
        commandId: 'tabs.removeEssential',
        args: { tabId: input.tabId }
      }
    ]
  }
  let pinLabel = t('Pin to space')
  if (input.kind === 'pinned') {
    pinLabel = t('Unpin')
  }
  return [
    {
      type: 'command',
      label: pinLabel,
      enabled: true,
      commandId: 'tabs.pinToggle',
      args: { tabId: input.tabId }
    },
    {
      type: 'command',
      label: t('Add to essentials'),
      enabled: true,
      commandId: 'tabs.makeEssential',
      args: { tabId: input.tabId }
    },
    moveToSpaceSubmenu(input),
    { type: 'newFolder', label: t('Move to new folder') }
  ]
}

function endGroup(input: TabMenuInput): TabMenuItem[] {
  const items: TabMenuItem[] = []
  if (!input.privateTab && input.kind !== 'regular') {
    items.push({
      type: 'command',
      label: t('Unload'),
      enabled: input.loaded,
      commandId: 'tabs.unload',
      args: { tabId: input.tabId }
    })
  }
  if ((input.privateTabCount ?? 0) >= 2) {
    items.push({
      type: 'command',
      label: t('Close all private tabs'),
      enabled: true,
      commandId: 'private.closeSession',
      args: {}
    })
  }
  items.push({
    type: 'command',
    label: t('Close'),
    enabled: true,
    commandId: 'tabs.close',
    args: { tabId: input.tabId }
  })
  return items
}

function joinGroups(groups: TabMenuItem[][]): TabMenuItem[] {
  const items: TabMenuItem[] = []
  for (const group of groups) {
    if (group.length === 0) {
      continue
    }
    if (items.length > 0) {
      items.push({ type: 'separator' })
    }
    for (const item of group) {
      items.push(item)
    }
  }
  return items
}

export function buildTabMenuItems(input: TabMenuInput): TabMenuItem[] {
  return joinGroups([pinnedUrlGroup(input), tabGroup(input), windowGroup(input), placementGroup(input), siteGroup(input), endGroup(input)])
}
