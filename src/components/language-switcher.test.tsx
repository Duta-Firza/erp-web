import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { LanguageSwitcher } from './language-switcher'

describe('LanguageSwitcher', () => {
  it('shows Indonesian as the default language', () => {
    render(<LanguageSwitcher />)

    expect(screen.getByRole('group', { name: 'Bahasa' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Bahasa Indonesia' })).toHaveAttribute(
      'aria-pressed',
      'true',
    )
    expect(screen.getByRole('button', { name: 'English' })).toHaveAttribute('aria-pressed', 'false')
    expect(document.documentElement.lang).toBe('id')
  })

  it('switches to English, updates <html lang> and remembers the choice', async () => {
    const user = userEvent.setup()
    render(<LanguageSwitcher />)

    await user.click(screen.getByRole('button', { name: 'English' }))

    expect(await screen.findByRole('group', { name: 'Language' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'English' })).toHaveAttribute('aria-pressed', 'true')
    expect(document.documentElement.lang).toBe('en')
    expect(window.localStorage.getItem('erp.language')).toBe('en')
  })
})
