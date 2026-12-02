import { renderHook, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { I18nextProvider } from 'react-i18next'
import { describe, expect, it, vi } from 'vitest'
import { i18n } from '@/i18n'
import { renderWithProviders } from '@/test/render'
import { useWeekdaySummary, WeekdayPicker } from './weekday-picker'

function Harness({ initial, onChange }: { initial: number[]; onChange: (days: number[]) => void }) {
  const [days, setDays] = useState(initial)
  return (
    <WeekdayPicker
      label="Hari kerja"
      value={days}
      onChange={(next) => {
        setDays(next)
        onChange(next)
      }}
    />
  )
}

describe('WeekdayPicker', () => {
  it('toggles days as checkboxes named by the full day name, sorted Monday first', async () => {
    const onChange = vi.fn()
    const user = userEvent.setup()
    renderWithProviders(<Harness initial={[5, 1]} onChange={onChange} />)

    expect(screen.getByRole('group', { name: 'Hari kerja' })).toBeInTheDocument()
    expect(screen.getByRole('checkbox', { name: 'Senin' })).toBeChecked()
    expect(screen.getByRole('checkbox', { name: 'Sabtu' })).not.toBeChecked()

    await user.click(screen.getByRole('checkbox', { name: 'Rabu' }))
    expect(onChange).toHaveBeenLastCalledWith([1, 3, 5])
    await user.click(screen.getByRole('checkbox', { name: 'Senin' }))
    expect(onChange).toHaveBeenLastCalledWith([3, 5])
  })

  it('attaches the error to the group', () => {
    renderWithProviders(
      <WeekdayPicker label="Hari kerja" value={[]} onChange={() => {}} error="Pilih satu hari." />,
    )
    const group = screen.getByRole('group', { name: 'Hari kerja' })
    expect(group).toHaveAttribute('aria-invalid', 'true')
    expect(group).toHaveAccessibleDescription('Pilih satu hari.')
  })
})

describe('useWeekdaySummary', () => {
  it('summarises a consecutive run as a range and other sets as a list', () => {
    const { result } = renderHook(() => useWeekdaySummary(), {
      wrapper: ({ children }) => <I18nextProvider i18n={i18n}>{children}</I18nextProvider>,
    })
    expect(result.current([1, 2, 3, 4, 5])).toBe('Senin–Jumat')
    expect(result.current([6, 1, 3])).toBe('Senin, Rabu, Sabtu')
    expect(result.current([1, 2])).toBe('Senin, Selasa')
    expect(result.current([])).toBe('—')
  })
})
