import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { HttpResponse, http } from 'msw'
import { describe, expect, it } from 'vitest'
import type {
  LeavePolicyPatch,
  LeaveSettings,
  LeaveType,
  LeaveTypeList,
  UpdateLeaveSettings,
} from '@/api/generated/model'
import { problem } from '@/test/fixtures'
import { leaveSettingsFixture, leaveTypeFixtures, leaveTypeIds } from '@/test/fixtures/leave'
import { server } from '@/test/msw/server'
import { renderRoute } from '@/test/render'

function serveTypes() {
  let types = leaveTypeFixtures()
  const policies: LeavePolicyPatch[] = []
  server.use(
    http.get('/api/v1/leave-types', () => HttpResponse.json<LeaveTypeList>(types)),
    http.get('/api/v1/leave-types/:id', ({ params }) => {
      const type = types.find((item) => item.id === params.id)
      return type ? HttpResponse.json<LeaveType>(type) : HttpResponse.json(null, { status: 404 })
    }),
    http.patch('/api/v1/leave-types/:id/policy', async ({ params, request }) => {
      const body = (await request.json()) as LeavePolicyPatch
      policies.push(body)
      if (body.accrualMethod === 'monthly' && body.entitlementDays === null) {
        return HttpResponse.json(
          {
            ...problem(422, 'VALIDATION_FAILED'),
            errors: [{ path: 'entitlementDays', code: 'entitlement_required', message: 'x' }],
          },
          { status: 422, headers: { 'Content-Type': 'application/problem+json' } },
        )
      }
      types = types.map((item) =>
        item.id === params.id
          ? {
              ...item,
              policy: { ...item.policy, ...body } as LeaveType['policy'],
              ruleLine: 'Lampiran wajib mulai 3 hari · boleh mundur 14 hari',
            }
          : item,
      )
      return HttpResponse.json<LeaveType>(types.find((item) => item.id === params.id) as LeaveType)
    }),
    http.post('/api/v1/leave-types/:id/mark-reviewed', ({ params }) => {
      types = types.map((item) =>
        item.id === params.id
          ? { ...item, reviewed: true, reviewedAt: new Date().toISOString() }
          : item,
      )
      return HttpResponse.json<LeaveType>(types.find((item) => item.id === params.id) as LeaveType)
    }),
    http.get('/api/v1/leave-settings', () =>
      HttpResponse.json<LeaveSettings>(leaveSettingsFixture()),
    ),
  )
  return policies
}

describe('leave settings', () => {
  it('groups the types by category, with their rule lines, badges and the review banner', async () => {
    serveTypes()
    renderRoute('/df/settings/leave')
    expect(
      await screen.findByText(/Nilai bawaan perlu diverifikasi HR sebelum dipakai\./),
    ).toHaveTextContent('2 jenis cuti aktif belum diverifikasi.')
    const annual = await screen.findByRole('heading', { name: 'Cuti tahunan' })
    const section = annual.closest('section') as HTMLElement
    expect(section).toHaveTextContent('12 hari/tahun · setelah 12 bulan')
    const sick = screen.getByRole('link', { name: /Sakit/ })
    expect(sick).toHaveTextContent('Belum diverifikasi')
    expect(screen.getByRole('link', { name: /Pengaturan umum/ })).toHaveTextContent(
      'Tahun kalender · mulai 1 Des 2026',
    )
  })

  it('requires a note from 3 days for sick leave, and marks it verified', async () => {
    const policies = serveTypes()
    const user = userEvent.setup()
    renderRoute(`/df/settings/leave/${leaveTypeIds.sick}`)
    expect(await screen.findByRole('heading', { level: 1, name: 'Sakit' })).toBeVisible()
    const threshold = screen.getByLabelText('Wajib mulai (hari)')
    expect(threshold).toHaveValue(2)
    await user.clear(threshold)
    await user.type(threshold, '3')
    await user.click(screen.getByRole('button', { name: 'Simpan' }))
    expect(await screen.findByText('Jenis cuti sudah disimpan.')).toBeVisible()
    expect(policies).toEqual([{ attachmentRequiredFromDays: 3 }])
    expect(
      await screen.findByText('Lampiran wajib mulai 3 hari · boleh mundur 14 hari'),
    ).toBeVisible()

    await user.click(screen.getByRole('button', { name: 'Tandai sudah diverifikasi' }))
    expect(await screen.findByText('Jenis cuti ditandai sudah diverifikasi.')).toBeVisible()
  })

  it("hides the balance fields without a balance, and shows the API's policy errors", async () => {
    serveTypes()
    const user = userEvent.setup()
    renderRoute(`/df/settings/leave/${leaveTypeIds.annual}`)
    await screen.findByRole('heading', { level: 1, name: 'Cuti tahunan' })
    expect(screen.getByRole('heading', { name: 'Sisa cuti' })).toBeVisible()
    await user.selectOptions(screen.getByLabelText('Cara pemberian'), 'monthly')
    await user.clear(screen.getByLabelText(/Hak per tahun/))
    await user.click(screen.getByRole('button', { name: 'Simpan' }))
    expect(await screen.findByText('Isi jumlah hari untuk cara pemberian ini.')).toBeVisible()

    await user.click(screen.getByRole('switch', { name: 'Memakai saldo' }))
    expect(screen.queryByRole('heading', { name: 'Sisa cuti' })).toBeNull()
    expect(screen.queryByLabelText('Cara pemberian')).toBeNull()
  })

  it('saves the general settings and explains a locked leave year', async () => {
    const saved: UpdateLeaveSettings[] = []
    server.use(
      http.get('/api/v1/leave-settings', () =>
        HttpResponse.json<LeaveSettings>({ ...leaveSettingsFixture(), basisLocked: true }),
      ),
      http.patch('/api/v1/leave-settings', async ({ request }) => {
        const body = (await request.json()) as UpdateLeaveSettings
        saved.push(body)
        return HttpResponse.json<LeaveSettings>({ ...leaveSettingsFixture(), ...body })
      }),
    )
    const user = userEvent.setup()
    renderRoute('/df/settings/leave/general')
    expect(await screen.findByText('Tidak bisa diubah karena saldo cuti sudah ada.')).toBeVisible()
    expect(screen.getByText(/Cuti bersama tidak memotong cuti tahunan/)).toBeVisible()
    const warning = screen.getByLabelText(/Peringatan sisa cuti hangus/)
    await user.clear(warning)
    await user.type(warning, '14')
    await user.click(screen.getByRole('button', { name: 'Simpan' }))
    expect(await screen.findByText('Pengaturan cuti sudah disimpan.')).toBeVisible()
    expect(saved).toEqual([{ expiryWarningDays: 14 }])
    expect(within(document.body).getByRole('link', { name: 'Atur di Hari libur' })).toHaveAttribute(
      'href',
      '/df/settings/holidays',
    )
  })
})
