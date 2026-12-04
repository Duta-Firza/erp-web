import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { HttpResponse, http } from 'msw'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { LeaveCalendar, LeaveCalendarScope, TeamList } from '@/api/generated/model'
import { ids } from '@/test/fixtures'
import { directoryCardOf } from '@/test/fixtures/attendance-team'
import { andiAccount, dewiAccount, employeeFixtures, employeeIds } from '@/test/fixtures/employees'
import { dewiOnLeave, leaveCalendarFixture, sitiHalfDay } from '@/test/fixtures/leave-mine'
import { setViewportWidth } from '@/test/media'
import { signedInAs } from '@/test/msw/handlers'
import { server } from '@/test/msw/server'
import { renderRoute } from '@/test/render'
import {
  entriesByDate,
  monthGridDates,
  shiftMonth,
  weekDates,
  weekRows,
  weekStart,
} from './calendar-model'

// "Today" is Thursday 10 December 2026: the week runs from Monday the 7th to Sunday the 13th.
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2026-12-10T03:00:00Z'))
})
afterEach(() => {
  vi.useRealTimers()
})

const leaves = [
  dewiOnLeave('2026-12-09'),
  dewiOnLeave('2026-12-10'),
  sitiHalfDay('2026-12-10'),
  dewiOnLeave('2026-12-22'),
]

/** Andi manages Siti, and Dewi reports to Siti. */
function fakeCalendarApi() {
  const asked: URLSearchParams[] = []
  const df = employeeFixtures().get(ids.df) ?? []
  server.use(
    signedInAs(andiAccount),
    http.get('/api/v1/me/team', () =>
      HttpResponse.json<TeamList>({
        data: df
          .filter((employee) => employee.id === employeeIds.siti)
          .map((employee) => ({
            ...directoryCardOf(employee),
            isDirect: true,
            employmentType: employee.employmentType,
            contractEndDate: null,
          })),
      }),
    ),
    http.get('/api/v1/leave/calendar', ({ request }) => {
      const params = new URL(request.url).searchParams
      asked.push(params)
      const scope = (params.get('scope') as LeaveCalendarScope | null) ?? 'direct'
      return HttpResponse.json<LeaveCalendar>(
        leaveCalendarFixture(leaves, params.get('from') ?? '', params.get('to') ?? '', {
          scope,
          employeeIds:
            scope === 'direct' ? [employeeIds.siti] : [employeeIds.siti, employeeIds.dewi],
          includePending: params.get('includePending') !== 'false',
          holidays: [{ date: '2026-12-25', name: 'Hari Raya Natal' }],
          // Andi approves Siti's requests; Dewi's go to Siti.
          canOpen: (leave) => leave.employeeId === employeeIds.siti,
        }),
      )
    }),
  )
  return asked
}

describe('team leave calendar model (LEV-07)', () => {
  it('builds Monday-first weeks and six-week months', () => {
    expect(weekStart('2026-12-10')).toBe('2026-12-07')
    expect(weekDates('2026-12-13')).toEqual([
      '2026-12-07',
      '2026-12-08',
      '2026-12-09',
      '2026-12-10',
      '2026-12-11',
      '2026-12-12',
      '2026-12-13',
    ])
    const december = monthGridDates('2026-12')
    expect(december[0]).toBe('2026-11-30')
    expect(december.at(-1)).toBe('2027-01-03')
    expect(december.length % 7).toBe(0)
    expect(december.length).toBeLessThanOrEqual(42)
    expect(shiftMonth('2026-12', 1)).toBe('2027-01')
  })

  it('groups people by day and by row for a week', () => {
    const calendar = leaveCalendarFixture(leaves, '2026-12-07', '2026-12-13', {
      scope: 'all',
      employeeIds: [employeeIds.siti, employeeIds.dewi],
    })
    expect(
      entriesByDate(calendar)
        .get('2026-12-10')
        ?.map((entry) => entry.employee.fullName),
    ).toEqual(['Dewi Lestari', 'Siti Rahma'])
    const rows = weekRows(calendar, weekDates('2026-12-10'))
    expect(rows.map((row) => row.employee.fullName)).toEqual(['Dewi Lestari', 'Siti Rahma'])
    expect([...(rows[0]?.days.keys() ?? [])]).toEqual(['2026-12-09', '2026-12-10'])
  })
})

describe('team leave calendar (LEV-07)', () => {
  it('shows "Tim" to a manager, with the week as day chips and the day\'s people on phones', async () => {
    const asked = fakeCalendarApi()
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
    renderRoute('/df/leave')
    const nav = await screen.findByRole('navigation', { name: 'Bagian cuti' })
    await user.click(within(nav).getByRole('link', { name: 'Tim' }))

    const days = await screen.findByRole('list', { name: 'Hari dalam minggu ini' })
    expect(within(days).getAllByRole('button')).toHaveLength(7)
    expect(asked.at(-1)?.get('from')).toBe('2026-12-07')
    expect(asked.at(-1)?.get('to')).toBe('2026-12-13')
    expect(asked.at(-1)?.get('scope')).toBe('direct')
    const today = within(days).getByRole('button', { name: /Kamis, 10 Des 2026, 1 orang cuti/ })
    expect(today).toHaveAttribute('aria-pressed', 'true')
    const people = screen.getByRole('region', { name: 'Yang cuti pada Kamis, 10 Des 2026' })
    expect(within(people).getByText('Siti Rahma')).toBeVisible()
    expect(within(people).getByText('½ pagi')).toBeVisible()
    expect(within(people).getByText('Menunggu')).toBeVisible()

    // Indirect reports add Dewi; hiding pending requests removes Siti's half day.
    await user.selectOptions(screen.getByLabelText('Cakupan'), 'all')
    await waitFor(() =>
      expect(
        within(screen.getByRole('region', { name: /^Yang cuti pada/ })).getByText('Dewi Lestari'),
      ).toBeVisible(),
    )
    await user.click(screen.getByRole('switch', { name: 'Tampilkan yang menunggu' }))
    await waitFor(() => expect(asked.at(-1)?.get('includePending')).toBe('false'))
    await waitFor(() =>
      expect(
        within(screen.getByRole('region', { name: /^Yang cuti pada/ })).queryByText('Siti Rahma'),
      ).toBeNull(),
    )
  })

  it('shows a week grid from 768 px and the entry in a sheet', async () => {
    fakeCalendarApi()
    setViewportWidth(1280)
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
    renderRoute('/df/leave/team?scope=all')

    const grid = await screen.findByRole('table', { name: 'Cuti minggu ini' })
    const rows = within(grid).getAllByRole('row')
    expect(rows).toHaveLength(3)
    await user.click(
      within(grid).getByRole('button', {
        name: 'Siti Rahma, Kamis, 10 Des 2026, Cuti tahunan, ½ pagi, Menunggu',
      }),
    )
    const sheet = await screen.findByRole('dialog', { name: 'Siti Rahma' })
    expect(within(sheet).getByText('Cuti tahunan')).toBeVisible()
    expect(within(sheet).getByText('Menunggu')).toBeVisible()
    // Andi approves Siti's request, so he may open it (`canOpen`)…
    expect(within(sheet).getByRole('link', { name: 'Lihat pengajuan' })).toHaveAttribute(
      'href',
      '/df/leave/requests/01938000-0000-7000-8000-00000000b301',
    )
    await user.keyboard('{Escape}')
    // …but not Dewi's, which goes to Siti: the summary only.
    await user.click(
      within(grid).getByRole('button', {
        name: 'Dewi Lestari, Kamis, 10 Des 2026, Cuti tahunan',
      }),
    )
    const dewi = await screen.findByRole('dialog', { name: 'Dewi Lestari' })
    expect(within(dewi).queryByRole('link', { name: 'Lihat pengajuan' })).toBeNull()
  })

  it('switches to the month with counts and lists a tapped day', async () => {
    const asked = fakeCalendarApi()
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
    renderRoute('/df/leave/team?scope=all')

    await screen.findByRole('list', { name: 'Hari dalam minggu ini' })
    await user.click(screen.getByRole('radio', { name: 'Bulan' }))
    const month = await screen.findByRole('list', { name: 'Kalender Desember 2026' })
    await waitFor(() => expect(asked.at(-1)?.get('from')).toBe('2026-11-30'))
    expect(asked.at(-1)?.get('to')).toBe('2027-01-03')
    await user.click(
      within(month).getByRole('button', { name: /^Selasa, 22 Des 2026, 1 orang cuti/ }),
    )
    expect(
      within(screen.getByRole('region', { name: 'Yang cuti pada Selasa, 22 Des 2026' })).getByText(
        'Dewi Lestari',
      ),
    ).toBeVisible()
    expect(
      within(month).getByRole('button', {
        name: /^Jumat, 25 Des 2026, 0 orang cuti, Libur: Hari Raya Natal/,
      }),
    ).toBeVisible()
  })

  it('has no "Tim" for an employee without reports', async () => {
    server.use(signedInAs(dewiAccount))
    renderRoute('/df/leave/team')
    expect(await screen.findByText('Kalender cuti tim hanya untuk atasan dan HR.')).toBeVisible()
  })
})
