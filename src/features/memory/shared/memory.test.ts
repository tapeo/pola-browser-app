import { describe, expect, it } from 'vitest'
import { formatMemory } from './memory'

const MIB = 1024 * 1024
const GIB = 1024 * MIB

describe('formatMemory', () => {
  it('uses whole megabytes below one gigabyte', () => {
    expect(formatMemory(0)).toBe('0 MB')
    expect(formatMemory(640 * MIB + 300 * 1024)).toBe('640 MB')
    expect(formatMemory(1023.4 * MIB)).toBe('1023 MB')
  })

  it('uses one decimal above one gigabyte', () => {
    expect(formatMemory(GIB)).toBe('1.0 GB')
    expect(formatMemory(1.24 * GIB)).toBe('1.2 GB')
    expect(formatMemory(12.35 * GIB)).toBe('12.3 GB')
  })
})

