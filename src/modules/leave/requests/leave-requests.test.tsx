import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { HttpResponse, http } from 'msw'
import { describe, expect, it } from 'vitest'
import type {
  ApprovalDetail,
  LeavePreview,
  LeaveRequestDetail,
  MyLeaveTypeList,
} from '@/api/generated/model'
import { meFixtures } from '@/test/fixtures'
import { dewiLeaveApproval } from '@/test/fixtures/approvals'
import { leaveTypeFixtures } from '@/test/fixtures/leave'
import { signedInAs } from '@/test/msw/handlers'
import { server } from '@/test/msw/server'
import { renderRoute } from '@/test/render'

const annual = leaveTypeFixtures()[0]
const myTypes: MyLeaveTypeList = annual
  ? [
      {
        id: annual.id,
        code: annual.code,
        name: annual.name,
        category: annual.category,
        color: annual.color,
        description: annual.description,
        paid: true,
        eligible: true,
        eligibleFrom: '2026-01-01',
        ruleLine: annual.ruleLine,
        rules: {
          counting: 'working_days',
          tracksBalance: true,
          allowHalfDay: true,
          minNoticeDays: 3,
          maxBackdateDays: 0,
          maxDaysPerRequest: null,
          periodLimitDays: null,
          periodLimitUnit: null,
          attachmentMode: 'none',
          attachmentRequiredFromDays: null,
          eligibleGender: 'any',
        },
      },
    ]
  : []

const preview: LeavePreview = {
  days: [
    {
      date: '2026-12-24',
      counted: true,
      amount: 1,
      reason: 'counted',
      holidayName: null,
      periodStart: '2026-01-01',
      attendanceRecorded: false,
    },
    {
      date: '2026-12-25',
      counted: false,
      amount: 0,
      reason: 'holiday',
      holidayName: 'Natal',
      periodStart: '2026-01-01',
      attendanceRecorded: false,
    },
  ],
  daysCount: 1,
  periods: [
    {
      periodStart: '2026-01-01',
      periodEnd: '2026-12-31',
      available: 7,
      requested: 1,
      after: 6,
      projected: true,
    },
  ],
  attachment: { required: false, allowed: false },
  warnings: [{ code: 'attendance_recorded', dates: ['2026-12-24'] }],
  errors: [],
}

describe('the leave request form', () => {
  it('previews the counted days and the balance, and sends with an Idempotency-Key', async () => {
    const keys: (string | null)[] = []
    server.use(
      http.get('/api/v1/me/leave/types', () => HttpResponse.json<MyLeaveTypeList>(myTypes)),
      http.post('/api/v1/leave-requests/preview', () => HttpResponse.json<LeavePreview>(preview)),
      http.post('/api/v1/leave-requests', ({ request }) => {
        keys.push(request.headers.get('Idempotency-Key'))
        return HttpResponse.json(
          { error: 'stop here' },
          { status: 409, headers: { 'Content-Type': 'application/problem+json' } },
        )
      }),
    )
    const user = userEvent.setup()
    renderRoute(`/df/leave/requests/new?type=${annual?.id}`)
    expect(await screen.findByRole('heading', { level: 1, name: 'Ajukan cuti' })).toBeVisible()
    expect(screen.getByText(annual?.ruleLine ?? '')).toBeVisible()
    await user.type(screen.getByLabelText(/^Mulai/), '2026-12-24')
    await user.type(screen.getByLabelText(/^Selesai/), '2026-12-25')
    expect(
      (await screen.findAllByText('1 hari kerja · 25 Des (Natal) tidak dihitung'))[0],
    ).toBeVisible()
    expect(screen.getAllByText('Tersedia 7 hari → sisa 6 hari')[0]).toBeVisible()
    expect(screen.getAllByText('Perkiraan')[0]).toBeVisible()
    expect(screen.getByText(/Kamu tercatat absen pada 24 Des 2026/)).toBeVisible()

    await user.type(screen.getByLabelText(/^Alasan/), 'Liburan.')
    await user.click(screen.getByRole('button', { name: 'Kirim pengajuan' }))
    await user.click(screen.getByRole('button', { name: 'Kirim pengajuan' }))
    expect(keys.length).toBeGreaterThanOrEqual(1)
    expect(new Set(keys).size).toBe(1)
    expect(keys[0]).toMatch(/^[0-9a-f-]{36}$/)
  })

  it('tells a member without an employment why there is no form', async () => {
    server.use(
      http.get('/api/v1/me/leave/types', () =>
        HttpResponse.json(
          {
            type: 'x',
            title: 'NOT_AN_EMPLOYEE',
            status: 403,
            code: 'NOT_AN_EMPLOYEE',
            detail: 'x',
            instance: '/',
            requestId: 'r',
          },
          { status: 403, headers: { 'Content-Type': 'application/problem+json' } },
        ),
      ),
    )
    renderRoute('/df/leave/requests/new')
    expect(
      await screen.findByText('Kamu belum terdaftar sebagai pegawai di perusahaan ini.'),
    ).toBeVisible()
  })
})

const detail: LeaveRequestDetail = {
  id: 'l-1',
  employee: { id: 'e-1', fullName: 'Dewi Lestari' },
  leaveType: {
    id: annual?.id ?? '',
    code: 'ANNUAL',
    name: 'Cuti tahunan',
    color: 'blue',
    category: 'annual',
  },
  startDate: '2026-12-21',
  endDate: '2026-12-23',
  halfDayPart: null,
  daysCount: 3,
  reason: 'Acara keluarga.',
  status: 'pending',
  origin: 'self',
  attachment: null,
  handover: { employeeId: 'e-2', fullName: 'Joko Susilo' },
  approval: {
    id: dewiLeaveApproval().id,
    status: 'pending',
    currentStep: 1,
    totalSteps: 2,
    pendingApprovers: [],
    needsAssignment: false,
  },
  decidedAt: null,
  decisionNote: null,
  cancelledAt: null,
  cancelKind: null,
  cancelReason: null,
  cancellation: null,
  createdAt: '2026-12-01T03:00:00Z',
  days: [],
  periods: [{ periodStart: '2026-01-01', days: -3 }],
  can: {
    withdraw: true,
    requestCancellation: false,
    withdrawCancellation: false,
    replaceAttachment: true,
    hrCancel: false,
  },
}

describe('the leave detail', () => {
  it('shows the request, its balance effect and timeline, and withdraws it', async () => {
    let current = detail
    server.use(
      signedInAs(meFixtures.companyAdmin),
      http.get('/api/v1/leave-requests/:id', () => HttpResponse.json<LeaveRequestDetail>(current)),
      http.get('/api/v1/approvals/:id', () =>
        HttpResponse.json<ApprovalDetail>(dewiLeaveApproval()),
      ),
      http.post('/api/v1/leave-requests/:id/withdraw', () => {
        current = {
          ...detail,
          status: 'cancelled',
          cancelKind: 'withdrawn',
          can: { ...detail.can, withdraw: false },
        }
        return HttpResponse.json<LeaveRequestDetail>(current)
      }),
    )
    const user = userEvent.setup()
    renderRoute('/df/leave/requests/l-1')
    expect(await screen.findByRole('heading', { level: 1, name: 'Cuti tahunan' })).toBeVisible()
    expect(screen.getByText('Saldo: −3 hari dari Cuti tahunan 2026')).toBeVisible()
    expect(screen.getByText('Joko Susilo')).toBeVisible()
    expect(await screen.findByText('Diajukan oleh Dewi Lestari')).toBeVisible()
    await user.click(screen.getByRole('button', { name: 'Batalkan pengajuan' }))
    await user.click(
      within(await screen.findByRole('alertdialog')).getByRole('button', {
        name: 'Batalkan pengajuan',
      }),
    )
    expect(await screen.findByText('Pengajuan cuti sudah dibatalkan.')).toBeVisible()
    expect(await screen.findByText('Dibatalkan olehmu.')).toBeVisible()
  })
})
