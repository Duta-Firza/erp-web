import { describe, expect, it } from 'vitest'
import { uuidv7 } from './uuid'

describe('uuidv7', () => {
  it('produces RFC 9562 version 7 UUIDs', () => {
    expect(uuidv7()).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/,
    )
  })

  it('starts with the millisecond timestamp, so IDs sort by time', () => {
    const now = Date.UTC(2026, 11, 2, 1, 30)
    const id = uuidv7(now)
    expect(Number.parseInt(id.replace(/-/g, '').slice(0, 12), 16)).toBe(now)
    expect(uuidv7(now + 1) > id).toBe(true)
  })

  it('is unique', () => {
    const ids = new Set(Array.from({ length: 1000 }, () => uuidv7(0)))
    expect(ids.size).toBe(1000)
  })
})
