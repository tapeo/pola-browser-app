import { ICON_CHOICES, ICON_KEYS } from '@/shared/common/icons'

import {
  COLOR_TOKENS,
  DENSITIES,
  HIDEABLE_PART_NAMES,
  MAX_CSS_CHARS,
  METRIC_TOKENS,
  PART_NAMES,
  PART_STYLE_PROPERTIES,
  REGION_NAMES,
  SIDEBAR_BLOCK_NAMES,
  SIDEBAR_POSITIONS,
  WINDOW_MATERIALS,
  allowedStatesForPart
} from './tokens'
import type { PartStyleProperty } from './tokens'
import type { TokenDefinition } from './token-types'
import { CORNER_SHAPE_PATTERN, FONT_WEIGHT_MAX, FONT_WEIGHT_MIN } from './token-format'

const COLOR_VALUE_DESCRIPTION = 'CSS color: #rgb, #rgba, #rrggbb, #rrggbbaa, rgb(), rgba() or transparent'
const COLOR_SCHEMA_PATTERN = '^(#[0-9a-fA-F]{3,4}|#[0-9a-fA-F]{6}|#[0-9a-fA-F]{8}|rgba?\\([^)]*\\)|transparent)$'
const IMAGE_SCHEMA_PATTERN =
  '^(#[0-9a-fA-F]{3,4}|#[0-9a-fA-F]{6}|#[0-9a-fA-F]{8}|rgba?\\([^)]*\\)|transparent|(repeating-)?(linear|radial|conic)-gradient\\(.*\\)|url\\(\\s*[\"\']?data:image/.*)$'
const CORNER_SHAPE_DESCRIPTION = 'round, squircle, bevel, notch, scoop or superellipse(k), k from -10 to 10'

function colorProperty(token: TokenDefinition): Record<string, unknown> {
  if (token.kind === 'shadow') {
    return { type: 'string', description: `${token.description}. CSS box-shadow value` }
  }
  if (token.image) {
    return {
      type: 'string',
      pattern: IMAGE_SCHEMA_PATTERN,
      description: `${token.description}. ${COLOR_VALUE_DESCRIPTION}, a CSS gradient or url(data:image/…)`
    }
  }
  return {
    type: 'string',
    pattern: COLOR_SCHEMA_PATTERN,
    description: `${token.description}. ${COLOR_VALUE_DESCRIPTION}`
  }
}

function radiusProperty(token: TokenDefinition): Record<string, unknown> {
  const description = `${token.description}. Number of px, capsule, or border-radius syntax with px and % values`
  return {
    description,
    oneOf: [
      { type: 'number', minimum: 0, maximum: 999, description },
      { type: 'string', maxLength: 300, description }
    ]
  }
}

function metricProperty(token: TokenDefinition): Record<string, unknown> {
  if (token.kind === 'length' || token.kind === 'number' || token.kind === 'duration') {
    const property: Record<string, unknown> = {
      type: 'number',
      description: token.description
    }
    if (token.min !== undefined) {
      property.minimum = token.min
    }
    if (token.max !== undefined) {
      property.maximum = token.max
    }
    if (token.step !== undefined) {
      property.multipleOf = token.step
    }
    return property
  }
  if (token.kind === 'font-weight') {
    return {
      type: 'number',
      minimum: FONT_WEIGHT_MIN,
      maximum: FONT_WEIGHT_MAX,
      description: token.description
    }
  }
  if (token.kind === 'radius') {
    return radiusProperty(token)
  }
  if (token.kind === 'corner-shape') {
    return {
      type: 'string',
      maxLength: 300,
      pattern: CORNER_SHAPE_PATTERN.source,
      description: `${token.description}. ${CORNER_SHAPE_DESCRIPTION}`
    }
  }
  if (token.kind === 'keyword') {
    return {
      type: 'string',
      enum: token.options,
      description: token.description
    }
  }
  return {
    type: 'string',
    maxLength: 300,
    description: token.description
  }
}

function partStyleProperty(property: PartStyleProperty): Record<string, unknown> {
  if (property.kind === 'background') {
    return {
      type: 'string',
      pattern: IMAGE_SCHEMA_PATTERN,
      description: `${property.description}. ${COLOR_VALUE_DESCRIPTION}, a CSS gradient or url(data:image/…)`
    }
  }
  if (property.kind === 'color') {
    return {
      type: 'string',
      pattern: COLOR_SCHEMA_PATTERN,
      description: `${property.description}. ${COLOR_VALUE_DESCRIPTION}`
    }
  }
  if (property.kind === 'shadow') {
    return { type: 'string', description: `${property.description}. CSS box-shadow value` }
  }
  if (property.kind === 'length' || property.kind === 'number' || property.kind === 'font-weight') {
    const node: Record<string, unknown> = { type: 'number', description: property.description }
    if (property.min !== undefined) {
      node.minimum = property.min
    }
    if (property.max !== undefined) {
      node.maximum = property.max
    }
    if (property.step !== undefined) {
      node.multipleOf = property.step
    }
    return node
  }
  if (property.kind === 'padding') {
    return {
      description: property.description,
      oneOf: [
        { type: 'number', minimum: 0, maximum: 48, description: property.description },
        { type: 'string', maxLength: 300, description: `${property.description}. One to four values in px or 0` }
      ]
    }
  }
  if (property.kind === 'radius') {
    return {
      description: `${property.description}. Number of px, capsule, or border-radius syntax with px and % values`,
      oneOf: [
        { type: 'number', minimum: 0, maximum: 999, description: property.description },
        { type: 'string', maxLength: 300, description: property.description }
      ]
    }
  }
  if (property.kind === 'corner-shape') {
    return {
      type: 'string',
      maxLength: 300,
      pattern: CORNER_SHAPE_PATTERN.source,
      description: `${property.description}. ${CORNER_SHAPE_DESCRIPTION}`
    }
  }
  if (property.kind === 'keyword') {
    return { type: 'string', enum: property.options, description: property.description }
  }
  return { type: 'string', maxLength: 300, description: property.description }
}

function partStyleSchema(): Record<string, unknown> {
  return {
    type: 'object',
    additionalProperties: false,
    properties: Object.fromEntries(PART_STYLE_PROPERTIES.map((property) => [property.name, partStyleProperty(property)]))
  }
}

function partStateSchema(): Record<string, unknown> {
  return {
    type: 'object',
    additionalProperties: false,
    properties: {
      colors: { type: 'object' },
      metrics: { type: 'object' },
      style: partStyleSchema()
    }
  }
}

function partStatesSchema(partName: (typeof PART_NAMES)[number]): Record<string, unknown> {
  const properties: Record<string, unknown> = {}
  for (const state of allowedStatesForPart(partName)) {
    properties[state] = partStateSchema()
  }
  return {
    type: 'object',
    additionalProperties: false,
    properties
  }
}

function partsSchemaFor(baseSchema: Record<string, unknown>, colorsSchema: Record<string, unknown>, metricsSchema: Record<string, unknown>): Record<string, unknown> {
  const properties: Record<string, unknown> = {}
  for (const name of PART_NAMES) {
    properties[name] = {
      type: 'object',
      additionalProperties: false,
      properties: {
        base: baseSchema,
        colors: colorsSchema,
        metrics: metricsSchema,
        style: partStyleSchema(),
        states: partStatesSchema(name)
      }
    }
  }
  return {
    type: 'object',
    additionalProperties: false,
    properties
  }
}

function propertiesFor(tokens: TokenDefinition[], builder: (token: TokenDefinition) => Record<string, unknown>): Record<string, unknown> {
  const properties: Record<string, unknown> = {}
  for (const token of tokens) {
    properties[token.name] = builder(token)
  }
  return properties
}

export function buildThemeJsonSchema(): Record<string, unknown> {
  const baseSchema = {
    type: 'object',
    additionalProperties: false,
    properties: {
      background: { type: 'string', description: 'Base background color' },
      foreground: { type: 'string', description: 'Base text color' },
      accent: { type: 'string', description: 'Base accent color' }
    }
  }
  const colorsSchema = {
    type: 'object',
    additionalProperties: false,
    properties: propertiesFor(COLOR_TOKENS, colorProperty)
  }
  const metricsSchema = {
    type: 'object',
    additionalProperties: false,
    properties: propertiesFor(METRIC_TOKENS, metricProperty)
  }
  const partsSchema = partsSchemaFor(baseSchema, colorsSchema, metricsSchema)
  const regionsSchema = {
    type: 'object',
    additionalProperties: false,
    properties: Object.fromEntries(
      REGION_NAMES.map((name) => [
        name,
        {
          type: 'object',
          additionalProperties: false,
          properties: {
            base: baseSchema,
            colors: colorsSchema,
            metrics: metricsSchema
          }
        }
      ])
    )
  }
  const iconsSchema = {
    type: 'object',
    additionalProperties: false,
    properties: Object.fromEntries(
      ICON_KEYS.map((key) => [
        key,
        {
          type: 'string',
          enum: ICON_CHOICES,
          description: `Icon used for ${key}`
        }
      ])
    )
  }
  const layoutSchema = {
    type: 'object',
    additionalProperties: false,
    properties: {
      'sidebar-position': {
        type: 'string',
        enum: [...SIDEBAR_POSITIONS],
        default: 'left',
        description: 'Side on which the sidebar sits'
      },
      density: {
        type: 'string',
        enum: [...DENSITIES],
        default: 'comfortable',
        description: 'Compact tightens rows, controls and spacing unless metrics override them'
      },
      'sidebar-order': {
        type: 'array',
        uniqueItems: true,
        items: { type: 'string', enum: [...SIDEBAR_BLOCK_NAMES] },
        description: 'Order of the sidebar blocks from top to bottom'
      },
      'hidden-parts': {
        type: 'array',
        uniqueItems: true,
        items: { type: 'string', enum: [...HIDEABLE_PART_NAMES] },
        description: 'Optional sidebar blocks to hide'
      }
    }
  }
  const variantSchema = {
    type: 'object',
    additionalProperties: false,
    properties: {
      base: baseSchema,
      colors: colorsSchema,
      metrics: metricsSchema,
      regions: regionsSchema,
      parts: partsSchema
    }
  }
  return {
    $schema: 'https://json-schema.org/draft/2020-12/schema',
    title: 'Pola theme',
    type: 'object',
    additionalProperties: false,
    required: ['version'],
    properties: {
      $schema: { type: 'string' },
      version: { const: 1 },
      name: { type: 'string' },
      appearance: { type: 'string', enum: ['system', 'light', 'dark'], default: 'system', description: 'Primary mode. A light or dark theme can support the other mode through variants.' },
      vibrancy: { type: 'boolean', default: true },
      material: {
        type: 'string',
        enum: [...WINDOW_MATERIALS],
        default: 'sidebar',
        description: 'macOS window material used while vibrancy is on'
      },
      base: baseSchema,
      colors: colorsSchema,
      variants: {
        type: 'object',
        additionalProperties: false,
        properties: {
          light: variantSchema,
          dark: variantSchema
        }
      },
      metrics: metricsSchema,
      regions: regionsSchema,
      parts: partsSchema,
      icons: iconsSchema,
      layout: layoutSchema,
      css: {
        description: 'Custom CSS: one string, or an array of lines joined with newlines; at most 64 KiB in total',
        oneOf: [
          { type: 'string', maxLength: MAX_CSS_CHARS },
          { type: 'array', items: { type: 'string' } }
        ]
      }
    }
  }
}
