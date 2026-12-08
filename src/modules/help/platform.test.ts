import { describe, expect, it } from 'vitest'
import { detectPlatform } from './platform'

function nav(userAgent: string, maxTouchPoints = 0): Navigator {
  return { userAgent, maxTouchPoints } as Navigator
}

describe('detectPlatform', () => {
  it('opens the tab of the current device first', () => {
    expect(detectPlatform(nav('Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)'))).toBe(
      'ios',
    )
    // iPadOS reports itself as a Mac with a touch screen.
    expect(detectPlatform(nav('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', 5))).toBe('ios')
    expect(detectPlatform(nav('Mozilla/5.0 (Linux; Android 14; Pixel 8) Chrome/131'))).toBe(
      'android',
    )
    expect(detectPlatform(nav('Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/131'))).toBe(
      'desktop',
    )
    expect(detectPlatform(nav('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)'))).toBe('desktop')
  })
})
