import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { HttpResponse, http } from 'msw'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type {
  ApplyAttendanceCorrection,
  ApprovalDetail,
  AttendanceCorrectionDetail,
  AttendanceCorrectionList,
  AttendanceCorrectionPreview,
  AttendanceCorrectionPreviewInput,
  AttendanceDayDetail,
  AttendanceMonth,
  DirectoryProfile,
  SubmitAttendanceCorrection,
} from '@/api/generated/model'
import { ids } from '@/test/fixtures'
import { dewiLeaveApproval } from '@/test/fixtures/approvals'
import {
  correctionDetailFixture,
  correctionIds,
  correctionListItemOf,
  correctionPreviewOf,
} from '@/test/fixtures/attendance-corrections'
import {
  attendanceMonthFixture,
  employeeDayDetail,
  employeeMonth,
} from '@/test/fixtures/attendance-days'
import { directoryCardOf } from '@/test/fixtures/attendance-team'
import { dewiAccount, employeeFixtures, employeeIds } from '@/test/fixtures/employees'
import { setViewportWidth } from '@/test/media'
import { signedInAs } from '@/test/msw/handlers'
import { server } from '@/test/msw/server'
import { renderRoute } from '@/test/render'

// "Today" is Tuesday 10 November 2026, 10:00 in Jakarta. Thursday the 5th is incomplete (no
// clock-out), Tuesday the 3rd late (08:12) and Wednesday the 4th absent.
const TODAY = '2026-11-10'

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2026-11-10T03:00:00Z'))
})
afterEach(() => {
  vi.useRealTimers()
})

const day = (date: string) => employeeDayDetail(employeeIds.dewi, date, TODAY)

/** Dewi's own days, the preview and "Kirim koreksi". */
function fakeCorrectionsApi() {
  const previews: AttendanceCorrectionPreviewInput[] = []
  const submitted: { body: SubmitAttendanceCorrection; key: string | null }[] = []
  server.use(
    signedInAs(dewiAccount),
    http.get('/api/v1/me/attendance/days', () =>
      HttpResponse.json<AttendanceMonth>(attendanceMonthFixture('2026-11', TODAY)),
    ),
    http.get('/api/v1/me/attendance/days/:date', ({ params }) =>
      HttpResponse.json<AttendanceDayDetail>(day(String(params.date))),
    ),
    http.post('/api/v1/attendance/corrections/preview', async ({ request }) => {
      const body = (await request.json()) as AttendanceCorrectionPreviewInput
      previews.push(body)
      return HttpResponse.json<AttendanceCorrectionPreview>(
        correctionPreviewOf(day(body.date), body.changes, TODAY),
      )
    }),
    http.post('/api/v1/attendance/corrections', async ({ request }) => {
      const body = (await request.json()) as SubmitAttendanceCorrection
      submitted.push({ body, key: request.headers.get('Idempotency-Key') })
      return HttpResponse.json<AttendanceCorrectionDetail>(
        correctionDetailFixture(day(body.date), body.changes, TODAY),
        { status: 201 },
      )
    }),
    http.get('/api/v1/attendance/corrections/:id', () =>
      HttpResponse.json<AttendanceCorrectionDetail>(
        correctionDetailFixture(
          day('2026-11-05'),
          [{ action: 'add', kind: 'out', time: '17:00', nextDay: false }],
          TODAY,
        ),
      ),
    ),
    http.get('/api/v1/approvals/:id', () =>
      HttpResponse.json<ApprovalDetail>({
        ...dewiLeaveApproval(),
        id: correctionIds.dewiApproval,
        requestType: 'attendance_correction',
        requestId: correctionIds.dewiPending,
      }),
    ),
  )
  return { previews, submitted }
}

describe('attendance corrections (ATT-12)', () => {
  it('offers "Ajukan koreksi" on a day inside the window, or the pending correction', async () => {
    fakeCorrectionsApi()
    server.use(
      http.get('/api/v1/me/attendance/days/:date', ({ params }) =>
        HttpResponse.json<AttendanceDayDetail>(
          String(params.date) === '2026-11-04'
            ? {
                ...day('2026-11-04'),
                canRequestCorrection: false,
                correction: { id: correctionIds.dewiPending, status: 'pending' },
              }
            : day(String(params.date)),
        ),
      ),
    )
    setViewportWidth(1280)
    const { router } = renderRoute('/df/attendance?day=2026-11-05')
    const panel = await screen.findByRole('complementary', { name: 'Detail hari' })
    const request = await within(panel).findByRole('link', { name: 'Ajukan koreksi' })
    expect(request).toHaveAttribute('href', '/df/attendance/corrections/new?date=2026-11-05')

    await router.navigate({
      to: '/$company/attendance',
      params: { company: 'df' },
      search: { day: '2026-11-04' },
    })
    expect(await within(panel).findByText('Koreksi menunggu persetujuan')).toBeVisible()
    expect(within(panel).getByRole('link', { name: 'Lihat koreksi' })).toHaveAttribute(
      'href',
      `/df/attendance/corrections/${correctionIds.dewiPending}`,
    )
    expect(within(panel).queryByRole('link', { name: 'Ajukan koreksi' })).toBeNull()
  })

  it('adds the missing clock-out, previews the day and sends it with an idempotency key', async () => {
    const api = fakeCorrectionsApi()
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
    const { router } = renderRoute('/df/attendance/corrections/new?date=2026-11-05')

    await screen.findByRole('heading', { level: 1, name: 'Ajukan koreksi' })
    const events = await screen.findByRole('region', { name: 'Absen pada hari ini' })
    expect(within(events).getByText('07.58 · Masuk')).toBeVisible()
    await user.click(screen.getByRole('button', { name: 'Tambah absen pulang' }))
    const sheet = await screen.findByRole('dialog', { name: 'Tambah absen pulang' })
    await user.type(within(sheet).getByLabelText(/Jam/), '17:00')
    await user.click(within(sheet).getByRole('button', { name: 'Simpan' }))

    expect(screen.getByRole('region', { name: 'Absen baru' })).toHaveTextContent('Pulang 17:00')
    const result = await screen.findByRole('region', { name: 'Hasil koreksi' })
    const after = await within(result).findByRole('region', { name: 'Setelah koreksi' })
    expect(within(after).getByText('Hadir')).toBeVisible()
    expect(
      within(within(result).getByRole('region', { name: 'Saat ini' })).getByText('Tidak lengkap'),
    ).toBeVisible()
    expect(api.previews.at(-1)?.changes).toEqual([
      { action: 'add', kind: 'out', time: '17:00', nextDay: false },
    ])

    await user.click(screen.getByRole('button', { name: 'Kirim koreksi' }))
    expect(await screen.findByText('Alasan minimal 10 karakter.')).toBeVisible()
    await user.type(screen.getByLabelText(/Alasan/), 'Lupa absen pulang karena rapat.')
    await user.click(screen.getByRole('button', { name: 'Kirim koreksi' }))

    await waitFor(() => expect(api.submitted).toHaveLength(1))
    expect(api.submitted[0]?.key).toMatch(/^[0-9a-f-]{36}$/)
    expect(api.submitted[0]?.body).toMatchObject({
      date: '2026-11-05',
      reason: 'Lupa absen pulang karena rapat.',
      attachmentFileId: null,
    })
    await waitFor(() =>
      expect(router.state.location.pathname).toBe(
        `/df/attendance/corrections/${correctionIds.dewiPending}`,
      ),
    )
    expect(
      await screen.findByText('Koreksi sudah dikirim. Menunggu persetujuan Siti Rahma.'),
    ).toBeVisible()
  })

  it('changes a clock-in time as a void and an addition, and shows a broken rule', async () => {
    const api = fakeCorrectionsApi()
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
    renderRoute('/df/attendance/corrections/new?date=2026-11-03')

    await user.click(await screen.findByRole('button', { name: 'Ubah jam 08.12 · Masuk' }))
    const sheet = await screen.findByRole('dialog', { name: 'Ubah jam masuk' })
    const time = within(sheet).getByLabelText(/Jam/)
    expect(time).toHaveValue('08:12')
    await user.clear(time)
    await user.type(time, '08:00')
    await user.click(within(sheet).getByRole('button', { name: 'Simpan' }))
    expect(screen.getByText('Diubah ke 08:00')).toBeVisible()
    await waitFor(() => expect(api.previews.at(-1)?.changes).toHaveLength(2))
    expect(api.previews.at(-1)?.changes[0]).toMatchObject({ action: 'void' })
    expect(api.previews.at(-1)?.changes[1]).toEqual({
      action: 'add',
      kind: 'in',
      time: '08:00',
      nextDay: false,
    })

    // Removing the clock-out too leaves a day that ends with a clock-in: fine on its own, but a
    // second clock-in breaks the alternation.
    await user.click(screen.getByRole('button', { name: 'Tambah absen masuk' }))
    const add = await screen.findByRole('dialog', { name: 'Tambah absen masuk' })
    await user.type(within(add).getByLabelText(/Jam/), '09:00')
    await user.click(within(add).getByRole('button', { name: 'Simpan' }))
    expect(
      await screen.findByText(
        'Urutan absen harus masuk, pulang, masuk, pulang, dimulai dengan masuk.',
      ),
    ).toBeVisible()
    expect(screen.getByRole('button', { name: 'Kirim koreksi' })).toBeDisabled()
  })

  it('shows the correction with the day before and after, and withdraws it', async () => {
    fakeCorrectionsApi()
    let withdrawn = false
    server.use(
      http.post('/api/v1/attendance/corrections/:id/withdraw', () => {
        withdrawn = true
        return HttpResponse.json<AttendanceCorrectionDetail>(
          correctionDetailFixture(
            day('2026-11-05'),
            [{ action: 'add', kind: 'out', time: '17:00', nextDay: false }],
            TODAY,
            { status: 'cancelled', can: { withdraw: false } },
          ),
        )
      }),
    )
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
    renderRoute(`/df/attendance/corrections/${correctionIds.dewiPending}`)

    expect(await screen.findByText('Dewi Lestari · Kamis, 5 Nov 2026')).toBeVisible()
    expect(screen.getByText('+ Pulang 17:00')).toBeVisible()
    expect(screen.getByText('Menunggu')).toBeVisible()
    const after = screen.getByRole('region', { name: 'Setelah koreksi' })
    expect(within(after).getByText('Baru')).toBeVisible()
    expect(
      screen.getByText('Lupa absen pulang karena rapat dengan klien sampai sore.'),
    ).toBeVisible()
    expect(screen.getByRole('link', { name: 'Kembali ke pengajuan' })).toHaveAttribute(
      'href',
      '/df/requests',
    )

    await user.click(screen.getByRole('button', { name: 'Batalkan pengajuan' }))
    const confirm = await screen.findByRole('alertdialog', { name: 'Batalkan pengajuan koreksi?' })
    await user.click(within(confirm).getByRole('button', { name: 'Batalkan pengajuan' }))
    await waitFor(() => expect(withdrawn).toBe(true))
    expect(await screen.findByText('Pengajuan koreksi sudah dibatalkan.')).toBeVisible()
  })

  it('strikes through voided events and names who approved the added one', async () => {
    const corrections = new Map([
      [
        `${employeeIds.dewi}:2026-11-03`,
        {
          id: correctionIds.dewiPending,
          status: 'approved' as const,
          changes: [
            { action: 'void' as const, eventId: day('2026-11-03').events[0]?.id ?? '' },
            { action: 'add' as const, kind: 'in' as const, time: '08:00', nextDay: false },
          ],
          approvedBy: { userId: ids.companyAdmin, fullName: 'Siti Rahma' },
        },
      ],
    ])
    server.use(
      signedInAs(dewiAccount),
      http.get('/api/v1/me/attendance/days', () =>
        HttpResponse.json<AttendanceMonth>(
          employeeMonth(employeeIds.dewi, '2026-11', TODAY, new Map(), new Map(), corrections),
        ),
      ),
      http.get('/api/v1/me/attendance/days/:date', ({ params }) =>
        HttpResponse.json<AttendanceDayDetail>(
          employeeDayDetail(
            employeeIds.dewi,
            String(params.date),
            TODAY,
            new Map(),
            new Map(),
            corrections,
          ),
        ),
      ),
    )
    setViewportWidth(1280)
    renderRoute('/df/attendance?day=2026-11-03')
    const panel = await screen.findByRole('complementary', { name: 'Detail hari' })
    const events = await within(panel).findByRole('region', { name: 'Absen pada hari ini' })
    const rows = within(events).getAllByRole('listitem')
    expect(rows).toHaveLength(3)
    // Oldest first: the added 08:00 clock-in, the voided 08:12 one, then the clock-out.
    const [added, voided] = rows as [HTMLElement, HTMLElement]
    expect(within(added).getByText('Disetujui oleh Siti Rahma')).toBeVisible()
    expect(within(added).getByText('Koreksi', { selector: 'span' })).toBeVisible()
    expect(within(voided).getByText('Dibatalkan lewat koreksi')).toBeVisible()
    expect(
      within(voided)
        .getByText(/08\.12/)
        .closest('p'),
    ).toHaveClass('line-through')
    expect(within(panel).getByText('Hari ini sudah dikoreksi.')).toBeVisible()
    // The late clock-in was moved to 08:00: no lateness any more.
    expect(within(panel).queryByText('Terlambat 12 mnt')).toBeNull()
  })

  it('lets HR apply a correction directly with a note', async () => {
    const dewi = (employeeFixtures().get(ids.df) ?? []).find(
      (employee) => employee.id === employeeIds.dewi,
    )
    if (!dewi) throw new Error('Dewi is missing from the fixtures')
    const applied: { body: ApplyAttendanceCorrection; key: string | null }[] = []
    server.use(
      http.get('/api/v1/attendance/employees/:id/days/:date', ({ params }) =>
        HttpResponse.json<AttendanceDayDetail>({
          ...day(String(params.date)),
          canRequestCorrection: false,
        }),
      ),
      http.get('/api/v1/directory/:id', () =>
        HttpResponse.json<DirectoryProfile>({
          ...directoryCardOf(dewi),
          email: 'dewi@example.test',
          departmentPath: [],
          directReports: [],
          positions: [],
          status: 'active',
          manager: null,
          workLocation: null,
          employment: null,
        }),
      ),
      http.post(
        '/api/v1/attendance/employees/:id/days/:date/corrections/preview',
        async ({ request, params }) => {
          const body = (await request.json()) as {
            changes: SubmitAttendanceCorrection['changes']
          }
          return HttpResponse.json<AttendanceCorrectionPreview>(
            correctionPreviewOf(day(String(params.date)), body.changes, TODAY),
          )
        },
      ),
      http.post('/api/v1/attendance/employees/:id/days/:date/corrections', async ({ request }) => {
        const body = (await request.json()) as ApplyAttendanceCorrection
        applied.push({ body, key: request.headers.get('Idempotency-Key') })
        return HttpResponse.json<AttendanceCorrectionDetail>(
          correctionDetailFixture(day('2026-11-05'), body.changes, TODAY, {
            status: 'approved',
            origin: 'hr',
            approval: null,
          }),
          { status: 201 },
        )
      }),
    )
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
    const { router } = renderRoute(
      `/df/attendance/corrections/new?employeeId=${employeeIds.dewi}&date=2026-11-05`,
    )
    expect(
      await screen.findByText(
        /Koreksi untuk Dewi Lestari langsung diterapkan, tanpa persetujuan\./,
      ),
    ).toBeVisible()
    await user.click(await screen.findByRole('button', { name: 'Tambah absen pulang' }))
    const sheet = await screen.findByRole('dialog', { name: 'Tambah absen pulang' })
    await user.type(within(sheet).getByLabelText(/Jam/), '17:30')
    await user.click(within(sheet).getByRole('button', { name: 'Simpan' }))
    // The HR preview shows the day before and after.
    const result = await screen.findByRole('region', { name: 'Hasil koreksi' })
    const after = await within(result).findByRole('region', { name: 'Setelah koreksi' })
    expect(within(after).getByText('Hadir')).toBeVisible()
    await user.type(screen.getByLabelText(/Catatan HR/), 'Dikonfirmasi atasan lewat telepon.')
    await user.click(screen.getByRole('button', { name: 'Terapkan koreksi' }))

    await waitFor(() => expect(applied).toHaveLength(1))
    expect(applied[0]?.key).toMatch(/^[0-9a-f-]{36}$/)
    expect(applied[0]?.body).toEqual({
      changes: [{ action: 'add', kind: 'out', time: '17:30', nextDay: false }],
      hrNote: 'Dikonfirmasi atasan lewat telepon.',
    })
    await waitFor(() =>
      expect(router.state.location.pathname).toBe(`/df/attendance/team/${employeeIds.dewi}`),
    )
  })

  it('lists every correction for HR and filters by status', async () => {
    const asked: URLSearchParams[] = []
    const item = correctionListItemOf(
      correctionDetailFixture(
        day('2026-11-05'),
        [{ action: 'add', kind: 'out', time: '17:00', nextDay: false }],
        TODAY,
      ),
    )
    server.use(
      http.get('/api/v1/attendance/corrections', ({ request }) => {
        const params = new URL(request.url).searchParams
        asked.push(params)
        const status = params.get('status')
        return HttpResponse.json<AttendanceCorrectionList>({
          data: status && status !== 'pending' ? [] : [item],
          nextCursor: null,
        })
      }),
    )
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
    renderRoute('/df/attendance/corrections')

    const nav = await screen.findByRole('navigation', { name: 'Bagian absensi' })
    expect(within(nav).getByRole('link', { name: 'Koreksi' })).toHaveAttribute(
      'aria-current',
      'page',
    )
    const list = await screen.findByRole('list', { name: 'Daftar koreksi' })
    const card = within(list).getByRole('link', { name: /Dewi Lestari/ })
    expect(card).toHaveTextContent('+ Pulang 17:00')
    expect(card).toHaveTextContent('Menunggu Siti Rahma')
    expect(card).toHaveAttribute('href', `/df/attendance/corrections/${correctionIds.dewiPending}`)

    await user.click(screen.getByRole('button', { name: 'Disetujui' }))
    expect(await screen.findByText('Belum ketemu koreksi yang cocok')).toBeVisible()
    expect(document.querySelector('svg[data-pose="search"]')).toBeInTheDocument()
    expect(asked.at(-1)?.get('status')).toBe('approved')
  })
})
