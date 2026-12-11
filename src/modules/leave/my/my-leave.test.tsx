import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { HttpResponse, http } from 'msw'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type {
  LeaveLedger,
  LeaveRequestDetail,
  LeaveRequestPage,
  MyLeaveBalanceList,
  MyLeaveTypeList,
  MyLeaveUsage,
} from '@/api/generated/model'
import { dewiAccount } from '@/test/fixtures/employees'
import { annualLedgerFixture, leaveTypeIds } from '@/test/fixtures/leave'
import {
  annualBalanceFixture,
  annualRef,
  leaveRequestOf,
  sickRef,
  usageFixture,
} from '@/test/fixtures/leave-mine'
import { setViewportWidth } from '@/test/media'
import { signedInAs } from '@/test/msw/handlers'
import { server } from '@/test/msw/server'
import { renderRoute } from '@/test/render'
import { mainBalance } from './home-leave-card'

// "Today" is 10 December 2026, 10:00 in Jakarta.
const TODAY = '2026-12-10'

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2026-12-10T03:00:00Z'))
})
afterEach(() => {
  vi.useRealTimers()
})

function detail(fields: Partial<LeaveRequestDetail>): LeaveRequestDetail {
  return {
    id: '01938000-0000-7000-8000-00000000b201',
    employee: { id: '01938000-0000-7000-8000-0000000040a3', fullName: 'Dewi Lestari' },
    leaveType: annualRef,
    startDate: '2026-12-14',
    endDate: '2026-12-15',
    halfDayPart: null,
    daysCount: 2,
    reason: 'Mengurus rumah.',
    status: 'approved',
    origin: 'self',
    attachment: null,
    handover: null,
    approval: null,
    decidedAt: '2026-12-02T03:00:00Z',
    decisionNote: null,
    cancelledAt: null,
    cancelKind: null,
    cancelReason: null,
    cancellation: null,
    createdAt: '2026-12-01T03:00:00Z',
    days: [],
    periods: [],
    can: {
      withdraw: false,
      requestCancellation: false,
      withdrawCancellation: false,
      replaceAttachment: false,
      hrCancel: false,
    },
    ...fields,
  }
}

const approved = leaveRequestOf(detail({}))
const pending = leaveRequestOf(
  detail({
    id: '01938000-0000-7000-8000-00000000b202',
    startDate: '2026-12-21',
    endDate: '2026-12-22',
    status: 'pending',
    approval: {
      id: '01938000-0000-7000-8000-00000000a202',
      status: 'pending',
      currentStep: 1,
      totalSteps: 2,
      needsAssignment: false,
      pendingApprovers: [
        { userId: '01938000-0000-7000-8000-000000000012', fullName: 'Siti Rahma' },
      ],
    },
  }),
)
const recorded = leaveRequestOf(
  detail({
    id: '01938000-0000-7000-8000-00000000b203',
    leaveType: { ...sickRef },
    startDate: '2026-11-03',
    endDate: '2026-11-03',
    daysCount: 1,
    origin: 'hr',
  }),
)

function fakeMyLeave(balances: MyLeaveBalanceList = [annualBalanceFixture(TODAY)]) {
  const asked: URLSearchParams[] = []
  const ledgers: URLSearchParams[] = []
  server.use(
    signedInAs(dewiAccount),
    http.get('/api/v1/me/leave/balances', () => HttpResponse.json<MyLeaveBalanceList>(balances)),
    http.get('/api/v1/me/leave/requests', ({ request }) => {
      const params = new URL(request.url).searchParams
      asked.push(params)
      const status = params.get('status')
      const from = params.get('from')
      const rows = [pending, approved, recorded].filter(
        (row) => (!status || row.status === status) && (!from || row.endDate >= from),
      )
      return HttpResponse.json<LeaveRequestPage>({ data: rows, nextCursor: null })
    }),
    http.get('/api/v1/me/leave/usage', () => HttpResponse.json<MyLeaveUsage>(usageFixture(TODAY))),
    http.get('/api/v1/me/leave/types', () =>
      HttpResponse.json<MyLeaveTypeList>([
        {
          id: sickRef.id,
          code: sickRef.code,
          name: sickRef.name,
          color: sickRef.color,
          category: sickRef.category,
          description: 'Sakit dengan surat dokter untuk lebih dari satu hari.',
          eligible: true,
          eligibleFrom: '2025-07-01',
          paid: true,
          ruleLine: 'Hari kerja · surat dokter mulai 2 hari',
          rules: {
            tracksBalance: false,
            counting: 'working_days',
            allowHalfDay: false,
            minNoticeDays: 0,
            maxBackdateDays: 30,
            maxDaysPerRequest: null,
            periodLimitDays: null,
            periodLimitUnit: null,
            attachmentMode: 'optional',
            attachmentRequiredFromDays: 2,
            eligibleGender: 'any',
          },
        },
      ]),
    ),
    http.get('/api/v1/me/leave/ledger', ({ request }) => {
      ledgers.push(new URL(request.url).searchParams)
      return HttpResponse.json<LeaveLedger>(annualLedgerFixture())
    }),
  )
  return { asked, ledgers }
}

describe('my leave (LEV-06)', () => {
  it('shows the balance card, upcoming leave, the requests and the other types', async () => {
    fakeMyLeave()
    renderRoute('/df/leave')

    const card = await screen.findByRole('link', { name: /Cuti tahunan.*7 hari tersedia/ })
    expect(card).toHaveTextContent('Saldo 9 · Menunggu 2')
    expect(card).toHaveTextContent('Hak 2026: 12 hari · Terbawa 3 hari s.d. 30 Jun 2026')
    expect(card).toHaveTextContent('Hak berikutnya: 12 hari pada 1 Jan 2027')
    expect(card).toHaveAttribute(
      'href',
      `/df/leave/balances/${leaveTypeIds.annual}?period=2026-01-01`,
    )

    const upcoming = await screen.findByRole('list', { name: 'Cuti mendatang' })
    // Only approved leave from today on: the leave HR recorded in November is over.
    expect(within(upcoming).getAllByRole('link')).toHaveLength(1)
    const requests = await screen.findByRole('list', { name: 'Daftar pengajuan cuti' })
    expect(requests).toHaveTextContent('Menunggu persetujuan Siti Rahma (langkah 1 dari 2)')
    expect(requests).toHaveTextContent('Dicatat oleh HR')

    const other = await screen.findByRole('list', { name: 'Jenis cuti tanpa saldo' })
    expect(within(other).getByText('1 hari tahun ini')).toBeVisible()
    // "Ajukan cuti" sticks to the bottom on phones.
    expect(screen.getByRole('link', { name: 'Ajukan cuti' })).toHaveAttribute(
      'href',
      '/df/leave/requests/new',
    )
  })

  it("asks for each list once: the route's loader and the page share their queries (OPS-08)", async () => {
    const api = fakeMyLeave()
    let balances = 0
    server.use(
      http.get('/api/v1/me/leave/balances', () => {
        balances += 1
        return HttpResponse.json<MyLeaveBalanceList>([annualBalanceFixture(TODAY)])
      }),
    )
    renderRoute('/df/leave')

    await screen.findByRole('list', { name: 'Daftar pengajuan cuti' })
    await screen.findByRole('list', { name: 'Cuti mendatang' })
    expect(balances).toBe(1)
    expect(api.asked.map((params) => params.toString()).sort()).toEqual([
      `status=approved&from=${TODAY}&limit=20`,
      'year=2026&limit=20',
    ])
  })

  it('filters the requests by status and opens the rules of another type', async () => {
    const api = fakeMyLeave()
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
    renderRoute('/df/leave')

    await screen.findByRole('list', { name: 'Daftar pengajuan cuti' })
    await user.click(screen.getByRole('radio', { name: 'Menunggu' }))
    await waitFor(() =>
      expect(api.asked.some((params) => params.get('status') === 'pending')).toBe(true),
    )
    await waitFor(() =>
      expect(
        within(screen.getByRole('list', { name: 'Daftar pengajuan cuti' })).getAllByRole('link'),
      ).toHaveLength(1),
    )

    await user.click(screen.getByRole('button', { name: /Sakit/ }))
    const sheet = await screen.findByRole('dialog', { name: 'Sakit' })
    expect(within(sheet).getByText('Hari kerja · surat dokter mulai 2 hari')).toBeVisible()
    expect(within(sheet).getByRole('link', { name: 'Ajukan Sakit' })).toHaveAttribute(
      'href',
      `/df/leave/requests/new?type=${sickRef.id}`,
    )
  })

  it('warns about expiring days and says when an employee becomes eligible', async () => {
    fakeMyLeave([
      annualBalanceFixture(TODAY, {
        expiringDays: 3,
        carriedExpiresOn: '2026-12-31',
        nextPeriodScheduled: 2,
      }),
      annualBalanceFixture(TODAY, {
        leaveType: {
          ...sickRef,
          id: leaveTypeIds.marriage,
          name: 'Cuti besar',
          category: 'long_rest',
        },
        entitled: 0,
        carriedIn: 0,
        balance: 0,
        available: 0,
        pending: 0,
        eligibleFrom: '2027-04-01',
      }),
    ])
    renderRoute('/df/leave')
    const balances = await screen.findByRole('region', { name: 'Saldo cuti' })
    const annual = await within(balances).findByRole('link', { name: /Cuti tahunan/ })
    expect(annual).toHaveTextContent('3 hari hangus pada 31 Des 2026')
    expect(annual).toHaveTextContent('Tahun depan: 2 hari sudah dijadwalkan')
    const later = within(balances).getByRole('link', { name: /Cuti besar/ })
    expect(later).toHaveTextContent('Berhak mulai 1 Apr 2027')
    expect(later).not.toHaveTextContent('Hak berikutnya')
  })

  it('tells a member without an employment that there is no leave here', async () => {
    renderRoute('/df/leave')
    expect(
      await screen.findByText('Kamu belum terdaftar sebagai pegawai di perusahaan ini.'),
    ).toBeVisible()
  })

  it('opens the balance detail with the year summary and the ledger, and moves a year back', async () => {
    const api = fakeMyLeave()
    setViewportWidth(1280)
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
    renderRoute(`/df/leave/balances/${leaveTypeIds.annual}`)

    expect(await screen.findByRole('heading', { level: 1, name: 'Cuti tahunan' })).toBeVisible()
    const summary = screen.getByRole('list', { name: 'Ringkasan tahun cuti' })
    expect(within(summary).getByText('Hak').nextSibling).toHaveTextContent('12 hari')
    expect(within(summary).getByText('Saldo').nextSibling).toHaveTextContent('9 hari')
    expect(await screen.findByRole('table', { name: 'Mutasi saldo' })).toBeVisible()
    expect(within(screen.getByRole('main')).getByRole('link', { name: 'Cuti' })).toHaveAttribute(
      'href',
      '/df/leave',
    )

    await user.click(screen.getByRole('button', { name: 'Tahun cuti sebelumnya' }))
    await waitFor(() => expect(api.ledgers.at(-1)?.get('periodStart')).toBe('2025-01-01'))
  })

  it('shows the main balance on Home', () => {
    const annual = annualBalanceFixture(TODAY)
    const other = annualBalanceFixture(TODAY, { leaveType: { ...sickRef, category: 'special' } })
    expect(mainBalance([other, annual])).toBe(annual)
    expect(mainBalance([other])).toBe(other)
    expect(mainBalance([])).toBeUndefined()
  })
})
