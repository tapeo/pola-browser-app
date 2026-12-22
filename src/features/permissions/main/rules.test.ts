import { describe, expect, it } from 'vitest'

import {
  createDefaultPermissionRules,
  deleteDecision,
  migratePermissionRules,
  permissionsSchema,
  readDecision,
  removeProfileRules,
  writeDecision,
  type OriginRules
} from './rules'

describe('permission decision rules', () => {
  it('writes, reads and deletes decisions per origin and key', () => {
    const rules: OriginRules = {}
    writeDecision(rules, 'https://meet.google.com', 'camera', 'allow')
    writeDecision(rules, 'https://meet.google.com', 'microphone', 'deny')
    expect(readDecision(rules, 'https://meet.google.com', 'camera')).toBe('allow')
    expect(readDecision(rules, 'https://meet.google.com', 'microphone')).toBe('deny')
    expect(readDecision(rules, 'https://meet.google.com', 'notifications')).toBeNull()
    deleteDecision(rules, 'https://meet.google.com', 'camera')
    expect(readDecision(rules, 'https://meet.google.com', 'camera')).toBeNull()
    deleteDecision(rules, 'https://meet.google.com', 'microphone')
    expect(rules).toEqual({})
  })

  it('migrates legacy media decisions to camera and microphone', () => {
    const state = {
      rules: {
        'pr_1': {
          'https://meet.google.com': {
            media: 'allow',
            notifications: 'deny'
          }
        }
      }
    }
    const migrated = migratePermissionRules(1, state) as typeof state
    expect(migrated.rules.pr_1['https://meet.google.com']).toEqual({
      camera: 'allow',
      microphone: 'allow',
      notifications: 'deny'
    })
    expect(permissionsSchema.safeParse(migrated).success).toBe(true)
  })

  it('keeps newer version data untouched and removes a profile', () => {
    const state = createDefaultPermissionRules()
    state.rules.pr_1 = {}
    writeDecision(state.rules.pr_1, 'https://example.com', 'camera', 'allow')
    expect(migratePermissionRules(2, state)).toEqual(state)
    removeProfileRules(state, 'pr_1')
    expect(state.rules).toEqual({})
  })
})
