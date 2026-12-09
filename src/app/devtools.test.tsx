import { act, renderHook } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { useDevtoolsHidden } from './devtools'

function press(init: KeyboardEventInit) {
  act(() => {
    window.dispatchEvent(new KeyboardEvent('keydown', init))
  })
}

describe('useDevtoolsHidden', () => {
  it('hides and shows the devtools with ⌥⇧D, and remembers the choice', () => {
    const { result, unmount } = renderHook(() => useDevtoolsHidden())
    expect(result.current).toBe(false)

    // Option+Shift+D types "Î" on a Mac: the physical key decides.
    press({ code: 'KeyD', key: 'Î', altKey: true, shiftKey: true })
    expect(result.current).toBe(true)
    expect(window.localStorage.getItem('erp.devtools.hidden')).toBe('true')
    unmount()

    // Still hidden after a reload, until the shortcut shows them again.
    const reloaded = renderHook(() => useDevtoolsHidden())
    expect(reloaded.result.current).toBe(true)
    press({ code: 'KeyD', key: 'Î', altKey: true, shiftKey: true })
    expect(reloaded.result.current).toBe(false)
    expect(window.localStorage.getItem('erp.devtools.hidden')).toBe('false')
  })

  it('ignores other shortcuts', () => {
    const { result } = renderHook(() => useDevtoolsHidden())
    press({ code: 'KeyD', key: 'd', shiftKey: true })
    press({ code: 'KeyD', key: 'd', altKey: true })
    press({ code: 'KeyD', key: 'd', altKey: true, shiftKey: true, metaKey: true })
    press({ code: 'KeyF', key: 'F', altKey: true, shiftKey: true })
    expect(result.current).toBe(false)
  })
})
