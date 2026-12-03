import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { renderWithProviders } from '@/test/render'
import { ClockButton } from './clock-button'

describe('ClockButton', () => {
  it('says what it does and calls back on a tap', async () => {
    const user = userEvent.setup()
    const onClick = vi.fn()
    renderWithProviders(<ClockButton kind="in" onClick={onClick} />)

    const button = screen.getByRole('button', { name: 'Absen Masuk' })
    expect(button).toHaveClass('min-h-14', 'w-full')
    await user.click(button)
    expect(onClick).toHaveBeenCalledOnce()
  })

  it('cannot be tapped twice while it locates or sends', async () => {
    const user = userEvent.setup()
    const onClick = vi.fn()
    const { rerender } = renderWithProviders(
      <ClockButton kind="out" phase="locating" onClick={onClick} />,
    )

    const button = screen.getByRole('button', { name: 'Mencari lokasi…' })
    expect(button).toBeDisabled()
    expect(button).toHaveAttribute('aria-busy', 'true')
    await user.click(button)
    expect(onClick).not.toHaveBeenCalled()

    rerender(<ClockButton kind="out" phase="sending" onClick={onClick} />)
    expect(screen.getByRole('button', { name: 'Mengirim…' })).toBeDisabled()
    rerender(<ClockButton kind="out" onClick={onClick} />)
    expect(screen.getByRole('button', { name: 'Absen Pulang' })).toBeEnabled()
  })

  it('is disabled with the reason attached, for example offline', () => {
    renderWithProviders(
      <>
        <ClockButton kind="in" disabled describedBy="why" onClick={() => {}} />
        <p id="why">Anda sedang offline.</p>
      </>,
    )
    const button = screen.getByRole('button', { name: 'Absen Masuk' })
    expect(button).toBeDisabled()
    expect(button).toHaveAccessibleDescription('Anda sedang offline.')
  })
})
