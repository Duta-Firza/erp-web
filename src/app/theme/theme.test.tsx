import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { ThemeSwitcher } from '@/components/theme-switcher'
import { setPrefersDark } from '@/test/media'
import initScript from '../../../public/theme-init.js?raw'
import { ThemeProvider } from './theme-provider'

function renderSwitcher() {
  return render(
    <ThemeProvider>
      <ThemeSwitcher />
    </ThemeProvider>,
  )
}

const root = document.documentElement

describe('theme', () => {
  it('starts light without a saved choice, even on a dark system', () => {
    setPrefersDark(true)
    renderSwitcher()

    expect(screen.getByRole('radio', { name: 'Terang' })).toBeChecked()
    expect(root).not.toHaveClass('dark')
    expect(root.style.colorScheme).toBe('light')
  })

  it('follows the system setting live once "Sistem" is chosen', async () => {
    const user = userEvent.setup()
    renderSwitcher()

    await user.click(screen.getByRole('radio', { name: 'Sistem' }))

    expect(window.localStorage.getItem('erp.theme')).toBe('system')
    expect(root).not.toHaveClass('dark')

    act(() => setPrefersDark(true))

    expect(root).toHaveClass('dark')
    expect(root.style.colorScheme).toBe('dark')
  })

  it('applies and remembers a manual choice, which overrides the system', async () => {
    const user = userEvent.setup()
    setPrefersDark(true)
    renderSwitcher()

    await user.click(screen.getByRole('radio', { name: 'Gelap' }))

    expect(root).toHaveClass('dark')
    expect(window.localStorage.getItem('erp.theme')).toBe('dark')

    await user.click(screen.getByRole('radio', { name: 'Terang' }))

    expect(root).not.toHaveClass('dark')
    expect(window.localStorage.getItem('erp.theme')).toBe('light')
  })

  it('restores the saved choice on start', () => {
    window.localStorage.setItem('erp.theme', 'dark')
    renderSwitcher()

    expect(screen.getByRole('radio', { name: 'Gelap' })).toBeChecked()
    expect(root).toHaveClass('dark')
  })

  it('updates the theme-color meta to match', async () => {
    const meta = document.createElement('meta')
    meta.name = 'theme-color'
    meta.content = '#ffffff'
    document.head.append(meta)
    const user = userEvent.setup()
    renderSwitcher()

    await user.click(screen.getByRole('radio', { name: 'Gelap' }))

    expect(meta.content).toBe('#1e1e21')
    meta.remove()
  })
})

describe('public/theme-init.js (runs before the app, to avoid a flash)', () => {
  const runInitScript = () => {
    // The script is a static file from public/, under our control.
    new Function(initScript)()
  }

  it.each([
    ['dark', false, true],
    ['light', true, false],
    ['system', true, true],
    ['system', false, false],
    [null, true, false],
    [null, false, false],
    ['bogus', true, false],
  ])('saved %s with system dark %s gives dark=%s', (saved, systemDark, expectDark) => {
    if (saved) window.localStorage.setItem('erp.theme', saved)
    setPrefersDark(systemDark)

    runInitScript()

    expect(root.classList.contains('dark')).toBe(expectDark)
    expect(root.style.colorScheme).toBe(expectDark ? 'dark' : 'light')
  })
})
