import type { ThemeWindowName } from './tokens'

export const PART_NAMES = [
  'nav-row',
  'url-bar',
  'essentials',
  'essential-tile',
  'tab-list',
  'tab-row',
  'folder-header',
  'media-bar',
  'download-bar',
  'sidebar-footer',
  'license-notice',
  'update-notice',
  'find-bar',
  'settings-nav-item',
  'download-row',
  'newtab-panel',
  'tab-drop-zone',
  'tab-drop-frame',
  'tab-drop-pill',
  'panel-header',
  'button',
  'icon-button',
  'text-field',
  'switch',
  'select',
  'chip',
  'form-group',
  'progress-bar',
  'loading-bar',
  'keycap'
] as const
export type ThemePartName = (typeof PART_NAMES)[number]

export type ThemePartWindow = ThemeWindowName | 'shared'

export interface ThemePartDefinition {
  name: ThemePartName
  window: ThemePartWindow
  description: string
}

export const PART_DEFINITIONS: ThemePartDefinition[] = [
  { name: 'nav-row', window: 'sidebar', description: 'Row of back, forward, reload and sidebar toolbar buttons' },
  { name: 'url-bar', window: 'sidebar', description: 'Address field row' },
  { name: 'essentials', window: 'sidebar', description: 'Strip of essential tabs' },
  { name: 'essential-tile', window: 'sidebar', description: 'Essential tab tile' },
  { name: 'tab-list', window: 'sidebar', description: 'List of pinned and regular tabs with folders' },
  { name: 'tab-row', window: 'sidebar', description: 'Tab row in the sidebar' },
  { name: 'folder-header', window: 'sidebar', description: 'Header of a pinned tab folder' },
  { name: 'media-bar', window: 'sidebar', description: 'Media playback bar' },
  { name: 'download-bar', window: 'sidebar', description: 'Download progress bar' },
  { name: 'sidebar-footer', window: 'sidebar', description: 'Footer of the sidebar with downloads, spaces and settings buttons' },
  { name: 'license-notice', window: 'sidebar', description: 'Trial, license and verification banner or card above the sidebar footer' },
  { name: 'update-notice', window: 'sidebar', description: 'Update available notice above the sidebar footer' },
  { name: 'find-bar', window: 'sidebar', description: 'Find in page bar' },
  { name: 'settings-nav-item', window: 'settings', description: 'Navigation item in the Settings sidebar' },
  { name: 'download-row', window: 'downloads', description: 'Row in the Downloads list' },
  { name: 'newtab-panel', window: 'newtab', description: 'New tab panel' },
  { name: 'tab-drop-zone', window: 'tab-drop', description: 'Drop target area for the main tab or the side panel' },
  { name: 'tab-drop-frame', window: 'tab-drop', description: 'Visual highlight frame inside a tab drop zone' },
  { name: 'tab-drop-pill', window: 'tab-drop', description: 'Floating label pill shown over a hovered tab drop zone' },
  { name: 'panel-header', window: 'sidebar', description: 'Header of the side panel with home, back, reload and close buttons' },
  { name: 'button', window: 'shared', description: 'Text button control' },
  { name: 'icon-button', window: 'shared', description: 'Icon-only button control' },
  { name: 'text-field', window: 'shared', description: 'Single-line or multi-line text input' },
  { name: 'switch', window: 'shared', description: 'On and off switch control' },
  { name: 'select', window: 'shared', description: 'Dropdown select control' },
  { name: 'chip', window: 'shared', description: 'Small chip control' },
  { name: 'form-group', window: 'shared', description: 'Group of form rows in Settings' },
  { name: 'progress-bar', window: 'shared', description: 'Progress bar track' },
  { name: 'loading-bar', window: 'loading-bar', description: 'Page loading bar' },
  { name: 'keycap', window: 'shared', description: 'Keyboard shortcut keycap' }
]

export interface ThemePartStateDefinition {
  name: string
  parts: ThemePartName[]
  values?: readonly string[]
  description: string
}

export const PART_STATES: ThemePartStateDefinition[] = [
  { name: 'active', parts: ['tab-row', 'essential-tile', 'settings-nav-item', 'icon-button'], description: 'Whether the tab, tile, navigation item or button is active' },
  { name: 'unloaded', parts: ['tab-row', 'essential-tile'], description: 'Whether the tab is unloaded' },
  { name: 'open', parts: ['folder-header'], description: 'Whether the folder is expanded' },
  { name: 'checked', parts: ['switch'], description: 'Whether the switch is turned on' },
  { name: 'variant', parts: ['button'], values: ['normal', 'primary', 'plain'], description: 'Visual variant of a button' },
  {
    name: 'hovered',
    parts: ['tab-drop-zone'],
    description: 'Whether the dragged tab is over the drop zone and can be dropped there'
  },
  {
    name: 'drop-zone',
    parts: ['tab-drop-zone'],
    values: ['main', 'panel'],
    description: 'Target area of the drop zone'
  },
  {
    name: 'panel-mode',
    parts: ['tab-drop-zone'],
    values: ['open', 'closed'],
    description: 'Whether the side panel is open or closed'
  }
]

export const UNIVERSAL_PART_STATES = ['hover', 'focus', 'pressed', 'disabled'] as const
export const DATA_PART_STATES = ['active', 'unloaded', 'open', 'checked', 'hovered'] as const

export type ThemePartStateKey = 'hover' | 'focus' | 'pressed' | 'disabled' | 'active' | 'unloaded' | 'open' | 'checked' | 'hovered'

export const PART_STATE_ORDER: readonly ThemePartStateKey[] = [
  'unloaded',
  'open',
  'hover',
  'active',
  'checked',
  'hovered',
  'focus',
  'pressed',
  'disabled'
]

const STATE_SELECTORS: Record<ThemePartStateKey, string> = {
  hover: ':hover',
  focus: ':focus-within',
  pressed: ':active',
  disabled: ':disabled',
  active: "[data-active='true']",
  unloaded: "[data-unloaded='true']",
  open: "[data-open='true']",
  checked: "[data-checked='true']",
  hovered: "[data-hovered='true']"
}

export function stateSelectorSuffix(state: ThemePartStateKey): string {
  return STATE_SELECTORS[state]
}

export function findPartDefinition(name: string): ThemePartDefinition | undefined {
  for (const part of PART_DEFINITIONS) {
    if (part.name === name) {
      return part
    }
  }
  return undefined
}

export function isThemePartName(name: string): name is ThemePartName {
  return (PART_NAMES as readonly string[]).includes(name)
}

export function allowedStatesForPart(name: ThemePartName): ThemePartStateKey[] {
  const result: ThemePartStateKey[] = [...UNIVERSAL_PART_STATES]
  for (const state of PART_STATES) {
    const declared = (DATA_PART_STATES as readonly string[]).includes(state.name)
    if (declared && state.parts.includes(name)) {
      result.push(state.name as ThemePartStateKey)
    }
  }
  return result
}

export const PART_BORDER_STYLES = ['none', 'solid', 'dashed', 'dotted', 'double'] as const

export type PartStyleKind =
  | 'background'
  | 'color'
  | 'shadow'
  | 'length'
  | 'radius'
  | 'corner-shape'
  | 'padding'
  | 'font'
  | 'font-weight'
  | 'keyword'
  | 'number'

export interface PartStyleProperty {
  name: string
  kind: PartStyleKind
  description: string
  min?: number
  max?: number
  step?: number
  options?: readonly string[]
}

export const PART_STYLE_PROPERTIES: PartStyleProperty[] = [
  { name: 'background', kind: 'background', description: 'Background color, gradient or data image' },
  { name: 'color', kind: 'color', description: 'Text color' },
  { name: 'border-color', kind: 'color', description: 'Border color' },
  { name: 'border-width', kind: 'length', description: 'Border width', min: 0, max: 8, step: 0.5 },
  { name: 'border-style', kind: 'keyword', description: 'Border style', options: PART_BORDER_STYLES },
  { name: 'radius', kind: 'radius', description: 'Corner radius' },
  { name: 'corner-shape', kind: 'corner-shape', description: 'Corner shape' },
  { name: 'shadow', kind: 'shadow', description: 'Box shadow' },
  { name: 'padding', kind: 'padding', description: 'Inner padding' },
  { name: 'gap', kind: 'length', description: 'Gap between children', min: 0, max: 48 },
  { name: 'height', kind: 'length', description: 'Height of the part', min: 12, max: 120 },
  { name: 'opacity', kind: 'number', description: 'Opacity from 0 to 1', min: 0, max: 1 },
  { name: 'font', kind: 'font', description: 'Font family' },
  { name: 'font-size', kind: 'length', description: 'Font size', min: 8, max: 36 },
  { name: 'font-weight', kind: 'font-weight', description: 'Font weight', min: 100, max: 900 },
  { name: 'blur', kind: 'length', description: 'Backdrop blur', min: 0, max: 40 }
]

export function findPartStyleProperty(name: string): PartStyleProperty | undefined {
  for (const property of PART_STYLE_PROPERTIES) {
    if (property.name === name) {
      return property
    }
  }
  return undefined
}
