import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { HttpResponse, http } from 'msw'
import { describe, expect, it } from 'vitest'
import type { AttendancePolicy, UpdateAttendancePolicyRequest } from '@/api/generated/model'
import { meFixtures } from '@/test/fixtures'
import { policyFixture } from '@/test/fixtures/attendance'
import { signedInAs } from '@/test/msw/handlers'
import { server } from '@/test/msw/server'
import { renderRoute } from '@/test/render'

function fakePolicyApi() {
  const state = { policy: policyFixture(), updates: [] as UpdateAttendancePolicyRequest[] }
  server.use(
    http.get('/api/v1/attendance-policy', () => HttpResponse.json<AttendancePolicy>(state.policy)),
    http.patch('/api/v1/attendance-policy', async ({ request }) => {
      const body = (await request.json()) as UpdateAttendancePolicyRequest
      state.updates.push(body)
      if (body.locationMode === 'enforce') {
        return HttpResponse.json(
          { title: 'x', status: 422, code: 'LOCATION_MODE_NOT_AVAILABLE', detail: 'x' },
          { status: 422, headers: { 'Content-Type': 'application/problem+json' } },
        )
      }
      const { locationMode, ...rest } = body
      state.policy = {
        ...state.policy,
        ...rest,
        ...(locationMode && { locationMode }),
        updatedAt: '2026-12-03T05:00:00Z',
      }
      return HttpResponse.json<AttendancePolicy>(state.policy)
    }),
  )
  return state
}

describe('attendance policy', () => {
  it('shows the policy in sections with help under each field', async () => {
    fakePolicyApi()
    renderRoute('/df/settings/attendance')

    for (const name of ['Lokasi', 'Waktu', 'Offline', 'Privasi']) {
      expect(await screen.findByRole('heading', { level: 2, name })).toBeVisible()
    }
    expect(screen.getByRole('switch', { name: 'Wajib lokasi saat absen' })).toBeChecked()
    expect(screen.getByRole('checkbox', { name: 'Kantor' })).toBeChecked()
    expect(screen.getByRole('checkbox', { name: 'Lapangan' })).not.toBeChecked()
    expect(screen.getByLabelText(/Batas akurasi GPS/)).toHaveAccessibleDescription(/Akurasi rendah/)
    expect(screen.getByLabelText(/Absen masuk paling cepat/)).toHaveValue(120)
    expect(screen.getByText(/tidak dapat dikembalikan/)).toBeVisible()
  })

  it('saves only what changed, with "Tanpa batas" as null', async () => {
    const api = fakePolicyApi()
    const user = userEvent.setup()
    renderRoute('/df/settings/attendance')

    await user.click(
      await screen.findByRole('switch', { name: 'Catatan wajib untuk absen yang ditandai' }),
    )
    await user.click(screen.getByRole('checkbox', { name: 'Hibrida' }))
    await user.click(screen.getByRole('switch', { name: 'Tanpa batas absen masuk lebih awal' }))
    expect(screen.queryByLabelText(/Absen masuk paling cepat/)).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Simpan' }))

    await waitFor(() => expect(api.updates).toHaveLength(1))
    expect(api.updates[0]).toEqual({
      noteRequiredWhenFlagged: true,
      flaggedArrangements: ['office', 'hybrid'],
      clockInEarlyMinutes: null,
    })
    expect(await screen.findByText(/Kebijakan absensi disimpan/)).toBeVisible()
  })

  it('warns when the retention gets shorter and checks the ranges', async () => {
    const api = fakePolicyApi()
    const user = userEvent.setup()
    renderRoute('/df/settings/attendance')

    const retention = await screen.findByLabelText(/Simpan data lokasi/)
    await user.clear(retention)
    await user.type(retention, '30')
    expect(screen.getByText(/Masa simpan lebih pendek/)).toBeVisible()
    await user.click(screen.getByRole('button', { name: 'Simpan' }))
    expect(await screen.findByText('Isi angka bulat 90–1825.')).toBeVisible()
    expect(api.updates).toHaveLength(0)
  })

  it('is read-only without the update permission', async () => {
    fakePolicyApi()
    const admin = meFixtures.companyAdmin
    server.use(
      signedInAs({
        ...admin,
        companies: admin.companies.map((company) => ({
          ...company,
          permissions: company.permissions.filter((code) => code !== 'attendance.policy.update'),
        })),
      }),
    )
    renderRoute('/df/settings/attendance')
    expect(
      await screen.findByText('Anda dapat melihat kebijakan ini, tetapi tidak dapat mengubahnya.'),
    ).toBeVisible()
    expect(screen.getByRole('switch', { name: 'Wajib lokasi saat absen' })).toBeDisabled()
    expect(screen.queryByRole('button', { name: 'Simpan' })).not.toBeInTheDocument()
    expect(within(screen.getByRole('main')).queryByRole('button', { name: 'Simpan' })).toBeNull()
  })
})
