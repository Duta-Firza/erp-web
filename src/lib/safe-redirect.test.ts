import { describe, expect, it } from 'vitest'
import { safeRedirect } from './safe-redirect'

describe('safeRedirect', () => {
  it.each([
    ['/', '/'],
    ['/attendance', '/attendance'],
    ['/df18/settings/audit?from=2026-11-01#entry', '/df18/settings/audit?from=2026-11-01#entry'],
    ['/a/../b', '/b'],
  ])('keeps the same-origin path %s', (target, expected) => {
    expect(safeRedirect(target)).toBe(expected)
  })

  it.each([
    ['an absolute URL', 'https://evil.example/phish'],
    ['a protocol-relative URL', '//evil.example/phish'],
    ['a backslash trick', '/\\evil.example'],
    ['a tab trick', '/\t/evil.example'],
    ['a javascript: URL', 'javascript:alert(1)'],
    ['a relative path', 'attendance'],
    ['the login page', '/login?redirect=/x'],
    ['an empty string', ''],
    ['a non-string', 42],
    ['undefined', undefined],
  ])('falls back to / for %s', (_name, target) => {
    expect(safeRedirect(target)).toBe('/')
  })

  it('uses the given fallback', () => {
    expect(safeRedirect('https://evil.example', '/group')).toBe('/group')
  })
})
