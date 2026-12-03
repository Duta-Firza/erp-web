import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { HttpResponse, http } from 'msw'
import { describe, expect, it } from 'vitest'
import type {
  AttendanceDayDetail,
  AttendanceDayLeave,
  AttendanceMonth,
  DirectoryProfile,
  TeamAttendance,
  TeamAttendanceMap,
  TeamFilter,
  TeamList,
  TeamScope,
  WorkLocationList,
} from '@/api/generated/model'
import { ids, meFixtures } from '@/test/fixtures'
import {
  attendanceDayDetailFixture,
  attendanceMonthFixture,
  dayLeaveFixture,
} from '@/test/fixtures/attendance-days'
import {
  directoryCardOf,
  teamAttendanceFixture,
  teamMapFixture,
} from '@/test/fixtures/attendance-team'
import { andiAccount, employeeFixtures, employeeIds } from '@/test/fixtures/employees'
import { workLocationFixtures } from '@/test/fixtures/work-locations'
import { setViewportWidth } from '@/test/media'
import { problemResponse, signedInAs } from '@/test/msw/handlers'
import { server } from '@/test/msw/server'
import { renderRoute } from '@/test/render'

const DATE = '2026-12-03'
const df = () =>
  (employeeFixtures().get(ids.df) ?? []).filter((employee) => employee.status === 'active')

/** Andi's direct report is Siti; Dewi reports to Siti. */
function fakeTeamApi(leaveDays?: ReadonlyMap<string, AttendanceDayLeave>) {
  const asked: URLSearchParams[] = []
  const inScope = (scope: TeamScope) =>
    scope === 'company'
      ? df()
      : df().filter((employee) =>
          scope === 'direct'
            ? employee.id === employeeIds.siti
            : employee.id === employeeIds.siti || employee.id === employeeIds.dewi,
        )
  server.use(
    http.get('/api/v1/me/team', () =>
      HttpResponse.json<TeamList>({
        data: df()
          .filter((employee) => employee.id === employeeIds.siti)
          .map((employee) => ({
            ...directoryCardOf(employee),
            isDirect: true,
            employmentType: employee.employmentType,
            contractEndDate: null,
          })),
      }),
    ),
    http.get('/api/v1/attendance/team', ({ request }) => {
      const params = new URL(request.url).searchParams
      asked.push(params)
      const scope = (params.get('scope') as TeamScope | null) ?? 'direct'
      return HttpResponse.json<TeamAttendance>(
        teamAttendanceFixture(
          inScope(scope),
          params.get('date') ?? DATE,
          scope,
          (params.get('status') as TeamFilter | null) ?? undefined,
          params.get('q') ?? undefined,
          leaveDays,
        ),
      )
    }),
    http.get('/api/v1/attendance/team/map', ({ request }) => {
      const params = new URL(request.url).searchParams
      const scope = (params.get('scope') as TeamScope | null) ?? 'direct'
      return HttpResponse.json<TeamAttendanceMap>(teamMapFixture(inScope(scope), DATE, scope))
    }),
    http.get('/api/v1/attendance/employees/:id/days', ({ params, request }) =>
      params.id === employeeIds.andi
        ? problemResponse(404, 'NOT_FOUND')
        : HttpResponse.json<AttendanceMonth>(
            attendanceMonthFixture(
              new URL(request.url).searchParams.get('month') ?? '2026-12',
              DATE,
            ),
          ),
    ),
    http.get('/api/v1/work-locations', () =>
      HttpResponse.json<WorkLocationList>({
        data: workLocationFixtures().get(ids.df) ?? [],
        nextCursor: null,
      }),
    ),
    http.get('/api/v1/me/attendance/days', () =>
      HttpResponse.json<AttendanceMonth>(attendanceMonthFixture('2026-12', DATE)),
    ),
    http.get('/api/v1/attendance/employees/:id/days/:date', ({ params }) =>
      HttpResponse.json<AttendanceDayDetail>(attendanceDayDetailFixture(String(params.date), DATE)),
    ),
    http.get('/api/v1/directory/:id', ({ params }) => {
      const employee = df().find((candidate) => candidate.id === params.id)
      return employee
        ? HttpResponse.json<DirectoryProfile>({
            ...directoryCardOf(employee),
            email: employee.person.email,
            departmentPath: [],
            directReports: [],
            positions: [],
            status: 'active',
            manager: null,
            workLocation: null,
            employment: null,
          })
        : problemResponse(404, 'NOT_FOUND')
    }),
  )
  return asked
}

describe('team attendance', () => {
  it('shows a "Tim" sub-tab to a manager, with counts and person cards', async () => {
    fakeTeamApi()
    server.use(signedInAs(andiAccount))
    const user = userEvent.setup()
    renderRoute('/df/attendance')
    const nav = await screen.findByRole('navigation', { name: 'Bagian absensi' })
    await user.click(await within(nav).findByRole('link', { name: 'Tim' }))

    const counts = await screen.findByRole('list', { name: 'Jumlah per status' })
    expect(within(counts).getByRole('button', { name: /Hadir 1/ })).toBeVisible()
    const people = screen.getByRole('list', { name: 'Orang dalam cakupan' })
    expect(within(people).getAllByRole('link')).toHaveLength(1)
    expect(within(people).getByText('Siti Rahma')).toBeVisible()
    expect(within(people).getByText('Di Kantor Pusat Jakarta · 20 m')).toBeVisible()
  })

  it('lists people on leave as "Cuti" with the type, and half a day as "½ cuti" (ATT-13)', async () => {
    fakeTeamApi(
      new Map([
        [
          `${employeeIds.siti}:${DATE}`,
          dayLeaveFixture({ leaveTypeName: 'Cuti sakit', leaveTypeColor: 'red' }),
        ],
        [`${employeeIds.dewi}:${DATE}`, dayLeaveFixture({ portion: 'second_half' })],
      ]),
    )
    server.use(signedInAs(andiAccount))
    renderRoute(`/df/attendance/team?scope=all&date=${DATE}`)

    const counts = await screen.findByRole('list', { name: 'Jumlah per status' })
    expect(within(counts).getByRole('button', { name: /Cuti 1/ })).toBeVisible()
    const people = screen.getByRole('list', { name: 'Orang dalam cakupan' })
    const siti = within(people).getByRole('link', { name: /Siti Rahma/ })
    expect(within(siti).getByText('Cuti')).toBeVisible()
    expect(within(siti).getByText('Cuti sakit')).toBeVisible()
    const dewi = within(people).getByRole('link', { name: /Dewi/ })
    expect(within(dewi).getByText('Sedang bekerja')).toBeVisible()
    expect(within(dewi).getByText('½ cuti')).toBeVisible()
    expect(within(dewi).getByText('Cuti tahunan · setengah hari (siang)')).toBeVisible()
  })

  it('adds indirect reports and filters with a tap on a count', async () => {
    const asked = fakeTeamApi()
    server.use(signedInAs(andiAccount))
    const user = userEvent.setup()
    const { router } = renderRoute('/df/attendance/team')

    await user.click(await screen.findByText('Semua bawahan'))
    const people = await screen.findByRole('list', { name: 'Orang dalam cakupan' })
    await waitFor(() => expect(within(people).getAllByRole('link')).toHaveLength(2))
    expect(
      within(people).getByText(
        'Di luar lokasi kerja · 3,1 km dari Kantor Pusat Jakarta · Jl. HR Rasuna Said, Kuningan Timur, Setiabudi, Jakarta Selatan',
      ),
    ).toBeVisible()
    expect(within(people).getByText('Terlambat 12 mnt')).toBeVisible()

    await user.click(screen.getByRole('button', { name: /^Terlambat 1/ }))
    await waitFor(() => expect(router.state.location.search).toMatchObject({ status: 'late' }))
    await waitFor(() => expect(within(people).getAllByRole('link')).toHaveLength(1))
    expect(screen.getByRole('button', { name: /^Terlambat 1/ })).toHaveAttribute(
      'aria-pressed',
      'true',
    )
    expect(asked.at(-1)?.get('status')).toBe('late')
  })

  it("shows times in the team response's timezone, without asking for the company", async () => {
    fakeTeamApi()
    const asked: string[] = []
    server.use(
      signedInAs(andiAccount),
      http.get('/api/v1/attendance/team', () =>
        HttpResponse.json<TeamAttendance>({
          ...teamAttendanceFixture(
            df().filter((employee) => employee.id === employeeIds.siti),
            DATE,
            'direct',
          ),
          timezone: 'Asia/Makassar',
        }),
      ),
      http.get('/api/v1/company', ({ request }) => {
        asked.push(request.url)
        return problemResponse(403, 'FORBIDDEN')
      }),
      http.get('/api/v1/me/attendance/today', ({ request }) => {
        asked.push(request.url)
        return problemResponse(403, 'NOT_AN_EMPLOYEE')
      }),
    )
    renderRoute('/df/attendance/team')
    const people = await screen.findByRole('list', { name: 'Orang dalam cakupan' })
    // Siti clocked in at 07:55 in Jakarta: 08.55 in Makassar.
    expect(await within(people).findByText('Masuk 08.55')).toBeVisible()
    expect(asked).toEqual([])
  })

  it('shows the map with markers and the list beside it from 768 px', async () => {
    fakeTeamApi()
    server.use(signedInAs(andiAccount))
    setViewportWidth(1280)
    renderRoute('/df/attendance/team?scope=all')
    expect(await screen.findByRole('table')).toBeVisible()
    const map = await screen.findByRole('complementary', { name: 'Peta' })
    const onMap = await within(map).findByRole('list', { name: 'Orang di peta' })
    expect(within(onMap).getAllByRole('listitem')).toHaveLength(2)
  })

  it('gives HR the company scope with a department filter', async () => {
    const asked = fakeTeamApi()
    server.use(
      signedInAs(meFixtures.companyAdmin),
      http.get('/api/v1/me/team', () => HttpResponse.json<TeamList>({ data: [] })),
    )
    renderRoute('/df/attendance/team?scope=company')
    const people = await screen.findByRole('list', { name: 'Orang dalam cakupan' })
    expect(within(people).getAllByRole('link')).toHaveLength(3)
    expect(screen.getByLabelText('Departemen')).toBeVisible()
    expect(asked.at(-1)?.get('scope')).toBe('company')
  })

  it("opens a member's month with the person's name and their day", async () => {
    fakeTeamApi()
    server.use(signedInAs(andiAccount))
    setViewportWidth(1280)
    renderRoute(`/df/attendance/team/${employeeIds.siti}?month=2026-12&day=2026-12-02`)
    expect(await screen.findByRole('heading', { level: 2, name: 'Siti Rahma' })).toBeVisible()
    const panel = await screen.findByRole('complementary', { name: 'Detail hari' })
    expect(await within(panel).findByText('Catatan: Kunjungan ke klien di Kuningan')).toBeVisible()
  })

  it('says when a person is outside the scope', async () => {
    fakeTeamApi()
    server.use(signedInAs(andiAccount))
    renderRoute(`/df/attendance/team/${employeeIds.andi}`)
    expect(await screen.findByText('Pegawai ini tidak ada dalam cakupan Anda.')).toBeVisible()
  })

  it('hides "Tim" for an employee without reports or company access', async () => {
    fakeTeamApi()
    server.use(
      signedInAs({ ...andiAccount, user: { ...andiAccount.user, id: 'x' } }),
      http.get('/api/v1/me/team', () => HttpResponse.json<TeamList>({ data: [] })),
      http.get('/api/v1/work-locations', () =>
        HttpResponse.json<WorkLocationList>({
          data: workLocationFixtures().get(ids.df) ?? [],
          nextCursor: null,
        }),
      ),
      http.get('/api/v1/me/attendance/days', () => problemResponse(403, 'NOT_AN_EMPLOYEE')),
    )
    renderRoute('/df/attendance')
    await screen.findByText('Anda belum terdaftar sebagai pegawai di perusahaan ini.')
    expect(screen.queryByRole('navigation', { name: 'Bagian absensi' })).not.toBeInTheDocument()
  })
})
