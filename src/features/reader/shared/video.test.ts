import { describe, expect, it } from 'vitest'
import { VIDEO_SOURCES } from './video'

describe('reader video sources', () => {
  it('accepts the players Readability keeps', () => {
    expect(VIDEO_SOURCES.test('https://www.youtube.com/embed/abc')).toBe(true)
    expect(VIDEO_SOURCES.test('https://www.youtube-nocookie.com/embed/abc')).toBe(true)
    expect(VIDEO_SOURCES.test('//player.vimeo.com/video/1')).toBe(true)
    expect(VIDEO_SOURCES.test('https://dailymotion.com/embed/video/1')).toBe(true)
  })

  it('rejects other sites that only mention a player', () => {
    expect(VIDEO_SOURCES.test('https://other.example/?x=//youtube.com/')).toBe(false)
    expect(VIDEO_SOURCES.test('https://youtube.com.other.example/embed/abc')).toBe(false)
    expect(VIDEO_SOURCES.test('javascript://youtube.com/')).toBe(false)
  })
})
