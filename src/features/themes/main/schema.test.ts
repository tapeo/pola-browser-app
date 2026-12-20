import { describe, expect, it } from 'vitest'

import { buildThemeJsonSchema } from './schema'
import { COLOR_TOKENS, HIDEABLE_PART_NAMES, METRIC_TOKENS, PART_NAMES, SIDEBAR_BLOCK_NAMES } from './tokens'

interface SchemaNode {
  type?: string
  description?: string
  pattern?: string
  enum?: string[]
  items?: SchemaNode
  minimum?: number
  maximum?: number
  multipleOf?: number
  oneOf?: SchemaNode[]
  properties?: Record<string, SchemaNode>
  additionalProperties?: boolean
}

describe('buildThemeJsonSchema', () => {
  it('describes every token and the top-level object', () => {
    const schema = buildThemeJsonSchema() as SchemaNode
    expect(schema.type).toBe('object')
    expect(schema.additionalProperties).toBe(false)
    const properties = schema.properties ?? {}
    expect(properties.version).toBeDefined()
    expect(properties.appearance).toBeDefined()
    expect(properties.vibrancy).toBeDefined()
    expect(properties.base).toBeDefined()
    expect(properties.variants).toBeDefined()
    expect(properties.css).toBeDefined()
    expect(properties.regions?.properties?.sidebar).toBeDefined()
    expect(properties.icons?.properties?.back?.enum).toBeDefined()
    expect(properties.material?.enum).toContain('sidebar')
    expect(properties.layout?.properties?.density?.enum).toEqual(['comfortable', 'compact'])
    expect(properties.layout?.properties?.['sidebar-position']?.enum).toEqual(['left', 'right'])
    expect(properties.layout?.properties?.['sidebar-order']?.items?.enum).toEqual([...SIDEBAR_BLOCK_NAMES])
    expect(properties.layout?.properties?.['hidden-parts']?.items?.enum).toEqual([...HIDEABLE_PART_NAMES])
    const colors = properties.colors?.properties ?? {}
    for (const token of COLOR_TOKENS) {
      expect(colors[token.name]).toBeDefined()
    }
    const metrics = properties.metrics?.properties ?? {}
    for (const token of METRIC_TOKENS) {
      expect(metrics[token.name]).toBeDefined()
    }
    expect(properties.variants?.properties?.light?.properties?.colors).toBeDefined()
    expect(properties.variants?.properties?.light?.properties?.metrics).toBeDefined()
    expect(properties.variants?.properties?.dark?.properties?.colors).toBeDefined()
    expect(properties.variants?.properties?.dark?.properties?.metrics).toBeDefined()
    expect(properties.parts).toBeDefined()
    expect(properties.variants?.properties?.light?.properties?.parts).toBeDefined()
    expect(properties.variants?.properties?.dark?.properties?.parts).toBeDefined()
    for (const part of PART_NAMES) {
      expect(properties.parts?.properties?.[part]).toBeDefined()
      expect(properties.parts?.properties?.[part]?.properties?.style?.properties?.radius).toBeDefined()
    }
    const folderHeaderStates = properties.parts?.properties?.['folder-header']?.properties?.states?.properties ?? {}
    expect(folderHeaderStates.open).toBeDefined()
    expect(folderHeaderStates.hover).toBeDefined()
    const urlBarStates = properties.parts?.properties?.['url-bar']?.properties?.states?.properties ?? {}
    expect(urlBarStates.open).toBeUndefined()
    expect(urlBarStates.hover).toBeDefined()
    const switchStates = properties.parts?.properties?.switch?.properties?.states?.properties ?? {}
    expect(switchStates.checked).toBeDefined()
  })

  it('describes radius tokens as a number or a border-radius string', () => {
    const schema = buildThemeJsonSchema() as SchemaNode
    const metrics = schema.properties?.metrics?.properties ?? {}
    const radius = metrics['essential-radius']
    expect(radius.oneOf?.length).toBe(2)
    expect(radius.oneOf?.[0].type).toBe('number')
    expect(radius.oneOf?.[1].type).toBe('string')
  })

  it('describes keyword, corner-shape and stepped number tokens', () => {
    const schema = buildThemeJsonSchema() as SchemaNode
    const metrics = schema.properties?.metrics?.properties ?? {}
    expect(metrics['essential-dropzone-border-style'].enum).toEqual(['solid', 'dashed', 'dotted'])
    expect(metrics['corner-shape'].pattern).toContain('superellipse')
    expect(metrics['essential-border-width'].multipleOf).toBe(0.5)
    expect(metrics['essential-size'].minimum).toBe(28)
    expect(metrics['essential-size'].maximum).toBe(56)
    expect(metrics['essential-press-scale'].type).toBe('number')
  })

  it('describes css as a string or an array of strings', () => {
    const schema = buildThemeJsonSchema() as SchemaNode
    const css = schema.properties?.css
    expect(css?.oneOf?.length).toBe(2)
    expect(css?.oneOf?.[0].type).toBe('string')
    expect(css?.oneOf?.[1].type).toBe('array')
    expect(css?.oneOf?.[1].items?.type).toBe('string')
    expect(schema.additionalProperties).toBe(false)
  })

  it('describes gradients and images only on background color tokens', () => {
    const schema = buildThemeJsonSchema() as SchemaNode
    const colors = schema.properties?.colors?.properties ?? {}
    expect(colors['sidebar-bg'].pattern).toContain('gradient')
    expect(colors['panel-bg'].pattern).toContain('data:image')
    expect(colors['chrome-bg'].pattern).toContain('gradient')
    expect(colors.label.pattern).toBeDefined()
    expect(colors.label.pattern).not.toContain('gradient')
  })
})
