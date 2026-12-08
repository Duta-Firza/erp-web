import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { HttpResponse, http } from 'msw'
import { describe, expect, it } from 'vitest'
import type { CompanySettings, UpdateCompanySettingsRequest } from '@/api/generated/model'
import { ids, meFixtures, problem } from '@/test/fixtures'
import { setViewportWidth } from '@/test/media'
import { problemResponse, signedInAs } from '@/test/msw/handlers'
import { server } from '@/test/msw/server'
import { renderRoute } from '@/test/render'

function fakeSettingsApi() {
  const state = {
    settings: {
      workWeek: [1, 2, 3, 4, 5],
      timezone: 'Asia/Jakarta',
      defaultLocale: 'id',
    } as CompanySettings,
    patches: [] as UpdateCompanySettingsRequest[],
    companyIds: [] as (string | null)[],
  }
  server.use(
    http.get('/api/v1/company-settings', ({ request }) => {
      state.companyIds.push(request.headers.get('X-Company-Id'))
      return HttpResponse.json<CompanySettings>(state.settings)
    }),
    http.patch('/api/v1/company-settings', async ({ request }) => {
      const body = (await request.json()) as UpdateCompanySettingsRequest
      state.patches.push(body)
      state.settings = { ...state.settings, ...body }
      return HttpResponse.json<CompanySettings>(state.settings)
    }),
  )
  return state
}

describe('company settings', () => {
  it('loads the active company settings and saves only the changes', async () => {
    const api = fakeSettingsApi()
    const user = userEvent.setup()
    renderRoute('/df/settings/general')

    const saturday = await screen.findByRole('checkbox', { name: 'Sabtu' })
    expect(api.companyIds).toContain(ids.df)
    expect(screen.getByRole('checkbox', { name: 'Senin' })).toBeChecked()
    expect(saturday).not.toBeChecked()
    expect(screen.getByRole('combobox', { name: /^Zona waktu/ })).toHaveValue('Asia/Jakarta')
    const save = screen.getByRole('button', { name: 'Simpan' })
    expect(save).toBeDisabled()

    await user.click(saturday)
    await user.selectOptions(screen.getByRole('combobox', { name: /^Zona waktu/ }), 'Asia/Makassar')
    await user.click(save)

    expect(await screen.findByText('Sip, pengaturan perusahaan sudah disimpan.')).toBeVisible()
    expect(api.patches).toEqual([{ workWeek: [1, 2, 3, 4, 5, 6], timezone: 'Asia/Makassar' }])
    await waitFor(() => expect(save).toBeDisabled())
  })

  it('needs at least one working day', async () => {
    const api = fakeSettingsApi()
    api.settings = { ...api.settings, workWeek: [1] }
    const user = userEvent.setup()
    renderRoute('/df/settings/general')

    await user.click(await screen.findByRole('checkbox', { name: 'Senin' }))
    await user.click(screen.getByRole('button', { name: 'Simpan' }))

    expect(await screen.findByText('Pilih minimal satu hari kerja.')).toBeVisible()
    expect(screen.getByRole('group', { name: 'Hari kerja dalam seminggu' })).toHaveAttribute(
      'aria-invalid',
      'true',
    )
    expect(api.patches).toEqual([])
  })

  it('shows WORK_WEEK_EMPTY from the API at the work week', async () => {
    fakeSettingsApi()
    server.use(
      http.patch('/api/v1/company-settings', () =>
        HttpResponse.json(
          {
            ...problem(422, 'WORK_WEEK_EMPTY'),
            errors: [{ path: 'workWeek', code: 'WORK_WEEK_EMPTY', message: 'Empty' }],
          },
          { status: 422, headers: { 'Content-Type': 'application/problem+json' } },
        ),
      ),
    )
    const user = userEvent.setup()
    renderRoute('/df/settings/general')

    await user.click(await screen.findByRole('checkbox', { name: 'Minggu' }))
    await user.click(screen.getByRole('button', { name: 'Simpan' }))

    expect(await screen.findByText('Pilih minimal satu hari kerja.')).toBeVisible()
  })

  it('is read-only for an HR admin', async () => {
    fakeSettingsApi()
    server.use(signedInAs(meFixtures.companyAdmin))
    renderRoute('/df/settings/general')

    expect(await screen.findByRole('checkbox', { name: 'Senin' })).toBeDisabled()
    expect(screen.getByRole('combobox', { name: /^Zona waktu/ })).toBeDisabled()
    expect(
      screen.getByText('Kamu bisa melihat pengaturan ini, tapi belum bisa mengubahnya.'),
    ).toBeVisible()
    expect(screen.queryByRole('button', { name: 'Simpan' })).toBeNull()
  })

  it('shows no access without the read permission', async () => {
    const [df18] = meFixtures.member.companies
    if (!df18) throw new Error('The member fixture has no company')
    server.use(signedInAs({ ...meFixtures.member, companies: [{ ...df18, permissions: [] }] }))
    renderRoute('/df18/settings/general')

    expect(await screen.findByText('Tidak ada akses')).toBeVisible()
  })

  it('shows an error with a retry when loading fails', async () => {
    server.use(http.get('/api/v1/company-settings', () => problemResponse(500, 'INTERNAL_ERROR')))
    renderRoute('/df/settings/general')

    expect(
      await screen.findByText(
        'Ups, ada kendala di server. Datamu aman. Coba lagi beberapa saat lagi, ya.',
      ),
    ).toBeVisible()
    expect(screen.getByRole('button', { name: 'Coba lagi' })).toBeVisible()
  })

  it('has a section navigation and Save in the header on desktop', async () => {
    fakeSettingsApi()
    setViewportWidth(1280)
    renderRoute('/df/settings/general')
    await screen.findByRole('checkbox', { name: 'Senin' })

    const header = screen
      .getByRole('heading', { level: 1, name: 'Pengaturan perusahaan' })
      .closest('div')?.parentElement as HTMLElement
    expect(within(header).getByRole('button', { name: 'Simpan' })).toBeInTheDocument()
    expect(screen.getByRole('navigation', { name: 'Bagian pengaturan' })).toBeInTheDocument()
  })
})
