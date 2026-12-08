import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { HttpResponse, http } from 'msw'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type {
  CreateLeaveAdjustment,
  CreateLeaveBulkGrant,
  Employee,
  HrCancelLeaveRequest,
  LeaveAdjustmentResult,
  LeaveBalanceImport,
  LeaveBalanceImportRowList,
  LeaveBalanceOverviewPage,
  LeaveBulkGrantPreview,
  LeaveBulkGrantPreviewInput,
  LeaveBulkGrantResult,
  LeaveLedger,
  LeaveLedgerListPage,
  LeaveRequestDetail,
  LeaveRequestPage,
  LeaveSettings,
  LeaveTypeList,
  MyLeaveBalanceList,
} from '@/api/generated/model'
import { ids, meFixtures } from '@/test/fixtures'
import { employeeFixtures, employeeIds } from '@/test/fixtures/employees'
import { annualLedgerFixture, leaveSettingsFixture, leaveTypeFixtures } from '@/test/fixtures/leave'
import {
  balanceImportFixture,
  balanceOverviewFixture,
  bulkPreviewFixture,
  invalidImportRowFixture,
  ledgerRowsFixture,
} from '@/test/fixtures/leave-manage'
import { annualBalanceFixture, annualRef } from '@/test/fixtures/leave-mine'
import { setViewportWidth } from '@/test/media'
import { signedInAs } from '@/test/msw/handlers'
import { server } from '@/test/msw/server'
import { renderRoute } from '@/test/render'

const saveBlob = vi.hoisted(() => vi.fn())
vi.mock('@/lib/download', () => ({ saveBlob }))

// "Today" is 10 December 2026; the company started using leave on 1 December (LEV-02).
const TODAY = '2026-12-10'

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2026-12-10T03:00:00Z'))
})
afterEach(() => {
  vi.useRealTimers()
})

const df = (): Employee[] => employeeFixtures().get(ids.df) ?? []

/** Siti is HR Admin in DF. */
function fakeManageApi() {
  const asked: { path: string; params: URLSearchParams }[] = []
  server.use(
    signedInAs(meFixtures.companyAdmin),
    http.get('/api/v1/leave-types', () => HttpResponse.json<LeaveTypeList>(leaveTypeFixtures())),
    http.get('/api/v1/leave-settings', () =>
      HttpResponse.json<LeaveSettings>(leaveSettingsFixture()),
    ),
    http.get('/api/v1/leave/balances', ({ request }) => {
      const params = new URL(request.url).searchParams
      asked.push({ path: 'balances', params })
      return HttpResponse.json<LeaveBalanceOverviewPage>({
        data: balanceOverviewFixture(df(), TODAY, {
          ended: params.get('employmentStatus') === 'ended',
          departmentId: params.get('departmentId') ?? undefined,
          q: params.get('q') ?? undefined,
        }),
        leaveType: annualRef,
        nextCursor: null,
      })
    }),
    http.get('/api/v1/leave-requests', ({ request }) => {
      asked.push({ path: 'requests', params: new URL(request.url).searchParams })
      return HttpResponse.json<LeaveRequestPage>({ data: [], nextCursor: null })
    }),
    http.get('/api/v1/leave/ledger', ({ request }) => {
      asked.push({ path: 'ledger', params: new URL(request.url).searchParams })
      return HttpResponse.json<LeaveLedgerListPage>({
        data: ledgerRowsFixture(df(), TODAY),
        nextCursor: null,
      })
    }),
  )
  return asked
}

describe('HR leave administration (LEV-08)', () => {
  it('lists every balance in a table, filters it, shows final balances and exports it', async () => {
    const asked = fakeManageApi()
    server.use(
      http.get('/api/v1/leave/reports/:view/export', () =>
        HttpResponse.text('csv', {
          headers: { 'Content-Disposition': 'attachment; filename="cuti-saldo-DF-2026.csv"' },
        }),
      ),
    )
    setViewportWidth(1280)
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
    renderRoute('/df/leave')
    const nav = await screen.findByRole('navigation', { name: 'Bagian cuti' })
    await user.click(within(nav).getByRole('link', { name: 'Kelola' }))

    expect(await screen.findByText(/Saldo awal belum diisi\./)).toBeVisible()
    const table = await screen.findByRole('table', { name: 'Saldo cuti pegawai' })
    expect(within(table).getByRole('link', { name: 'Dewi Lestari' })).toHaveAttribute(
      'href',
      `/df/leave/manage/employees/${employeeIds.dewi}`,
    )
    expect(asked.at(-1)?.params.get('periodStart')).toBe('2026-01-01')
    expect(asked.at(-1)?.params.get('leaveTypeId')).toBeTruthy()

    await user.selectOptions(screen.getByLabelText('Status kepegawaian'), 'ended')
    await waitFor(() => expect(asked.at(-1)?.params.get('employmentStatus')).toBe('ended'))
    expect(await within(screen.getByRole('table')).findByText('Saldo akhir')).toBeVisible()

    await user.click(screen.getByRole('button', { name: /Ekspor/ }))
    await user.click(await screen.findByRole('menuitem', { name: 'CSV' }))
    await waitFor(() => expect(saveBlob).toHaveBeenCalled())
    expect(saveBlob.mock.calls.at(-1)?.[1]).toBe('cuti-saldo-DF-2026.csv')
  })

  it('switches to the requests and the ledger of this month', async () => {
    const asked = fakeManageApi()
    setViewportWidth(1280)
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
    renderRoute('/df/leave/manage')

    await screen.findByRole('table', { name: 'Saldo cuti pegawai' })
    await user.click(screen.getByRole('radio', { name: 'Pengajuan' }))
    expect(await screen.findByText('Belum ada pengajuan cuti pada periode ini')).toBeVisible()
    const requests = asked.filter((call) => call.path === 'requests').at(-1)?.params
    expect(requests?.get('from')).toBe('2026-12-01')
    expect(requests?.get('to')).toBe('2026-12-31')

    await user.click(screen.getByRole('radio', { name: 'Mutasi' }))
    const ledger = await screen.findByRole('table', { name: 'Mutasi saldo pegawai' })
    expect(within(ledger).getAllByText('Hak cuti tahunan 2026').length).toBeGreaterThan(0)
    expect(within(ledger).getAllByText('+12').length).toBeGreaterThan(0)
  })

  it('adjusts a balance, asking first when it goes below the negative limit', async () => {
    const adjustments: { body: CreateLeaveAdjustment; key: string | null }[] = []
    fakeManageApi()
    server.use(
      http.get('/api/v1/employees/:id', ({ params }) => {
        const employee = df().find((candidate) => candidate.id === params.id)
        return employee
          ? HttpResponse.json<Employee>(employee)
          : HttpResponse.json({}, { status: 404 })
      }),
      http.get('/api/v1/leave/employees/:id/balances', () =>
        HttpResponse.json<MyLeaveBalanceList>([annualBalanceFixture(TODAY)]),
      ),
      http.get('/api/v1/leave/employees/:id/ledger', () =>
        HttpResponse.json<LeaveLedger>(annualLedgerFixture()),
      ),
      http.post('/api/v1/leave/employees/:id/adjustments', async ({ request }) => {
        const body = (await request.json()) as CreateLeaveAdjustment
        adjustments.push({ body, key: request.headers.get('Idempotency-Key') })
        return HttpResponse.json<LeaveAdjustmentResult>(
          {
            balance: annualBalanceFixture(TODAY, { balance: 9 + body.days }),
            entry: {
              id: '01938000-0000-7000-8000-00000000f101',
              employeeId: employeeIds.dewi,
              leaveTypeId: annualRef.id,
              period: { start: '2026-01-01', end: '2026-12-31' },
              entryType: 'adjustment',
              reasonCode: body.reasonCode,
              days: body.days,
              effectiveDate: TODAY,
              note: body.note,
              createdAt: new Date().toISOString(),
            },
          },
          { status: 201 },
        )
      }),
    )
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
    renderRoute(`/df/leave/manage/employees/${employeeIds.dewi}`)

    expect(await screen.findByRole('heading', { level: 1, name: 'Dewi Lestari' })).toBeVisible()
    await user.click(await screen.findByRole('button', { name: 'Sesuaikan saldo' }))
    const sheet = await screen.findByRole('dialog', { name: 'Sesuaikan saldo' })
    await user.click(within(sheet).getByRole('radio', { name: 'Kurangi' }))
    await user.type(within(sheet).getByLabelText(/Jumlah hari/), '12')
    await user.type(within(sheet).getByLabelText(/Catatan/), 'Koreksi saldo awal yang salah.')
    expect(within(sheet).getByText('Saldo setelahnya: -3 hari')).toBeVisible()
    await user.click(within(sheet).getByRole('button', { name: 'Simpan' }))
    expect(
      await within(sheet).findByText(
        'Saldo akan menjadi -3 hari, melewati batas minus. Tetap simpan?',
      ),
    ).toBeVisible()
    expect(adjustments).toHaveLength(0)
    await user.click(within(sheet).getByRole('button', { name: 'Ya, tetap simpan' }))

    await waitFor(() => expect(adjustments).toHaveLength(1))
    expect(adjustments[0]?.key).toMatch(/^[0-9a-f-]{36}$/)
    expect(adjustments[0]?.body).toMatchObject({
      periodStart: '2026-01-01',
      days: -12,
      reasonCode: 'correction',
      note: 'Koreksi saldo awal yang salah.',
    })
    expect(await screen.findByText('Saldo cuti Dewi Lestari sudah diperbarui.')).toBeVisible()
  })

  it('grants leave in bulk after a preview with the skip reasons', async () => {
    const previews: LeaveBulkGrantPreviewInput[] = []
    const grants: CreateLeaveBulkGrant[] = []
    fakeManageApi()
    server.use(
      http.post('/api/v1/leave/bulk-grants/preview', async ({ request }) => {
        const body = (await request.json()) as LeaveBulkGrantPreviewInput
        previews.push(body)
        return HttpResponse.json<LeaveBulkGrantPreview>(bulkPreviewFixture(df(), body))
      }),
      http.post('/api/v1/leave/bulk-grants', async ({ request }) => {
        const body = (await request.json()) as CreateLeaveBulkGrant
        grants.push(body)
        const preview = bulkPreviewFixture(df(), body)
        return HttpResponse.json<LeaveBulkGrantResult>(
          {
            id: '01938000-0000-7000-8000-00000000f001',
            granted: preview.granted,
            skipped: preview.skipped,
          },
          { status: 201 },
        )
      }),
    )
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
    renderRoute('/df/leave/manage/bulk-grant')

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Beri hak cuti massal' }),
    ).toBeVisible()
    await user.click(screen.getByRole('radio', { name: 'Jumlah tetap' }))
    await user.type(screen.getByLabelText(/Jumlah hari/), '2')
    await user.click(screen.getByRole('button', { name: 'Lanjut' }))
    await user.click(screen.getByRole('button', { name: 'Lanjut' }))

    const preview = await screen.findByRole('list', { name: 'Pratinjau pemberian' })
    expect(previews[0]).toMatchObject({ mode: 'fixed', days: 2, periodStart: '2026-01-01' })
    expect(within(preview).getByText('Masa kerja berakhir')).toBeVisible()
    expect(within(preview).getAllByText('+2 hari').length).toBeGreaterThan(0)
    await user.click(screen.getByRole('button', { name: 'Berikan hak cuti' }))
    const confirm = await screen.findByRole('alertdialog')
    await user.click(within(confirm).getByRole('button', { name: 'Berikan hak cuti' }))
    await waitFor(() => expect(grants).toHaveLength(1))
    expect(await screen.findAllByText(/pegawai diberi hak cuti, 1 dilewati\./)).not.toHaveLength(0)
  })

  it('confirms an opening-balance import after showing the invalid rows', async () => {
    fakeManageApi()
    let current: LeaveBalanceImport = balanceImportFixture('validated')
    server.use(
      http.get('/api/v1/leave-balance-imports/:id', () =>
        HttpResponse.json<LeaveBalanceImport>(current),
      ),
      http.get('/api/v1/leave-balance-imports/:id/rows', () =>
        HttpResponse.json<LeaveBalanceImportRowList>({
          data: [invalidImportRowFixture()],
          nextCursor: null,
        }),
      ),
      http.post('/api/v1/leave-balance-imports/:id/confirm', () => {
        current = balanceImportFixture('completed')
        return HttpResponse.json<LeaveBalanceImport>(current)
      }),
    )
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
    renderRoute('/df/leave/manage/opening-import?importId=01938000-0000-7000-8000-00000000e001')

    expect(await screen.findByText('2 baris siap · 1 baris bermasalah')).toBeVisible()
    expect(await screen.findByText('Nomor pegawai: Pegawai tidak ditemukan')).toBeVisible()
    await user.click(screen.getByRole('button', { name: 'Impor 2 baris' }))
    expect(await screen.findByText('2 saldo awal tercatat. 1 baris dilewati.')).toBeVisible()
    expect(screen.getByRole('heading', { name: 'Impor selesai!' })).toBeVisible()
    expect(document.querySelector('svg[data-pose="happy"]')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Unduh laporan kesalahan' })).toBeVisible()
  })

  it('lets HR cancel an approved leave with a reason', async () => {
    const cancels: HrCancelLeaveRequest[] = []
    server.use(
      signedInAs(meFixtures.companyAdmin),
      http.get('/api/v1/leave-requests/:id', () =>
        HttpResponse.json<LeaveRequestDetail>(hrCancellable()),
      ),
      http.post('/api/v1/leave-requests/:id/hr-cancel', async ({ request }) => {
        cancels.push((await request.json()) as HrCancelLeaveRequest)
        return HttpResponse.json<LeaveRequestDetail>({ ...hrCancellable(), status: 'cancelled' })
      }),
    )
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
    renderRoute('/df/leave/requests/01938000-0000-7000-8000-00000000b201')

    await user.click(await screen.findByRole('button', { name: 'Batalkan cuti' }))
    const sheet = await screen.findByRole('dialog', { name: 'Batalkan cuti ini?' })
    await user.click(within(sheet).getByRole('button', { name: 'Batalkan cuti' }))
    expect(await within(sheet).findByText('Alasan minimal 5 karakter.')).toBeVisible()
    await user.type(within(sheet).getByLabelText(/Alasan pembatalan/), 'Salah input tanggal.')
    await user.click(within(sheet).getByRole('button', { name: 'Batalkan cuti' }))
    await waitFor(() => expect(cancels).toEqual([{ reason: 'Salah input tanggal.' }]))
    expect(await screen.findByText('Cuti sudah dibatalkan.')).toBeVisible()
  })
})

function hrCancellable(): LeaveRequestDetail {
  return {
    id: '01938000-0000-7000-8000-00000000b201',
    employee: { id: employeeIds.dewi, fullName: 'Dewi Lestari' },
    leaveType: {
      id: '01938000-0000-7000-8000-00000000d001',
      code: 'ANNUAL',
      name: 'Cuti tahunan',
      color: 'blue',
      category: 'annual',
    },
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
      hrCancel: true,
    },
  }
}
