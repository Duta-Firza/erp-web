import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { HttpResponse, http } from 'msw'
import { describe, expect, it } from 'vitest'
import { ids, meFixtures, problem } from '@/test/fixtures'
import { setViewportWidth } from '@/test/media'
import { fakeAuditApi } from '@/test/msw/fake-audit'
import { signedInAs } from '@/test/msw/handlers'
import { server } from '@/test/msw/server'
import { renderRoute } from '@/test/render'

describe('company audit log', () => {
  it('lists the company entries, newest first, as cards', async () => {
    const api = fakeAuditApi()
    server.use(signedInAs(meFixtures.companyAdmin))
    renderRoute('/df18/settings/audit')

    const list = await screen.findByRole('list', { name: 'Entri audit' })
    const rows = within(list).getAllByRole('button')
    expect(rows.map((row) => row.textContent)).toEqual([
      expect.stringContaining('Admin Grup mengubah perusahaan'),
      expect.stringContaining('CLI membuat penetapan peran'),
    ])
    expect(within(rows[0] as HTMLElement).getByText('Diubah')).toBeVisible()
    expect(api.companyIds[0]).toBe(ids.df18)
  })

  it('opens an entry full screen on mobile with a readable diff, and goes back', async () => {
    fakeAuditApi()
    server.use(signedInAs(meFixtures.companyAdmin))
    const user = userEvent.setup()
    const { router } = renderRoute('/df18/settings/audit')

    await user.click(await screen.findByRole('button', { name: /mengubah perusahaan/ }))

    expect(await screen.findByRole('heading', { name: 'Detail entri' })).toBeVisible()
    expect(router.state.location.search).toEqual({ entry: '01938000-0000-7000-8000-0000000a0003' })
    const changes = screen.getByRole('heading', { name: 'Perubahan' }).parentElement as HTMLElement
    expect(within(changes).getByText('Nama tampilan')).toBeVisible()
    expect(within(changes).getByText('Duta Firza 18')).toBeVisible()
    expect(within(changes).getByText('DF Delapan Belas')).toBeVisible()
    expect(within(changes).getAllByText('Disembunyikan')).toHaveLength(2)
    expect(screen.getByText('203.0.113.7')).toBeVisible()
    expect(screen.getByText(/Zona waktu Anda:/)).toBeVisible()

    await user.click(screen.getByRole('button', { name: 'Kembali ke log' }))
    expect(await screen.findByRole('list', { name: 'Entri audit' })).toBeVisible()
  })

  it('filters by entity type in the filter sheet, through the URL', async () => {
    const api = fakeAuditApi()
    server.use(signedInAs(meFixtures.companyAdmin))
    const user = userEvent.setup()
    const { router } = renderRoute('/df18/settings/audit')
    await screen.findByRole('list', { name: 'Entri audit' })

    await user.click(screen.getByRole('button', { name: 'Filter' }))
    const sheet = await screen.findByRole('dialog', { name: 'Filter' })
    await user.selectOptions(within(sheet).getByLabelText('Jenis data'), 'role_assignment')
    await user.click(within(sheet).getByRole('button', { name: 'Terapkan' }))

    await waitFor(() =>
      expect(router.state.location.search).toEqual({ entityType: 'role_assignment' }),
    )
    expect(await screen.findByRole('button', { name: /Jenis: Penetapan peran/ })).toBeVisible()
    await waitFor(() => expect(api.requests.at(-1)?.get('entityType')).toBe('role_assignment'))
  })

  it('loads the next page with the cursor', async () => {
    const api = fakeAuditApi({ pageSize: 1 })
    server.use(signedInAs(meFixtures.companyAdmin))
    const user = userEvent.setup()
    renderRoute('/df18/settings/audit')
    const list = await screen.findByRole('list', { name: 'Entri audit' })
    expect(within(list).getAllByRole('button')).toHaveLength(1)

    await user.click(screen.getByRole('button', { name: 'Muat lebih banyak' }))

    await waitFor(() => expect(within(list).getAllByRole('button')).toHaveLength(2))
    expect(api.requests.at(-1)?.get('cursor')).toBe('1')
  })

  it('refuses a reversed date range without asking the API', async () => {
    const api = fakeAuditApi()
    server.use(signedInAs(meFixtures.companyAdmin))
    renderRoute('/df18/settings/audit?from=2026-12-02&to=2026-11-01')

    expect(await screen.findByText('Tanggal mulai harus sebelum tanggal akhir.')).toBeVisible()
    expect(api.requests).toEqual([])
  })

  it('sends the chosen days as an inclusive start and an exclusive end', async () => {
    const api = fakeAuditApi()
    server.use(signedInAs(meFixtures.companyAdmin))
    renderRoute('/df18/settings/audit?from=2026-11-01&to=2026-11-30')
    await screen.findByRole('list', { name: 'Entri audit' })

    const params = api.requests[0]
    expect(new Date(params?.get('from') ?? '').getTime()).toBe(new Date(2026, 10, 1).getTime())
    expect(new Date(params?.get('to') ?? '').getTime()).toBe(new Date(2026, 11, 1).getTime())
  })

  it('explains a range the API refuses', async () => {
    server.use(
      signedInAs(meFixtures.companyAdmin),
      http.get('/api/v1/audit-logs', () =>
        HttpResponse.json(
          {
            ...problem(422, 'AUDIT_RANGE_TOO_LONG'),
            errors: [{ path: 'from', code: 'AUDIT_RANGE_TOO_LONG', message: 'x' }],
          },
          { status: 422, headers: { 'Content-Type': 'application/problem+json' } },
        ),
      ),
    )
    renderRoute('/df18/settings/audit')

    expect(await screen.findByText('Rentang tanggal paling lama 1 tahun.')).toBeVisible()
  })

  it('filters by the actor of an entry', async () => {
    fakeAuditApi()
    server.use(signedInAs(meFixtures.companyAdmin))
    const user = userEvent.setup()
    const { router } = renderRoute('/df18/settings/audit')

    await user.click(await screen.findByRole('button', { name: /mengubah perusahaan/ }))
    await user.click(await screen.findByRole('button', { name: 'Lihat aktivitas orang ini' }))

    await waitFor(() => expect(router.state.location.search).toEqual({ actor: ids.superAdmin }))
    expect(await screen.findByRole('button', { name: /Pelaku: Admin Grup/ })).toBeVisible()
  })

  it('shows a table and the detail in a side panel on desktop', async () => {
    setViewportWidth(1280)
    fakeAuditApi()
    server.use(signedInAs(meFixtures.companyAdmin))
    const user = userEvent.setup()
    renderRoute('/df18/settings/audit')

    const table = await screen.findByRole('table')
    expect(
      within(table)
        .getAllByRole('columnheader')
        .map((cell) => cell.textContent),
    ).toEqual([expect.stringMatching(/^Waktu \(.+\)$/), 'Pelaku', 'Tindakan', 'Data', 'IP'])

    await user.click(within(table).getByRole('button', { name: /mengubah perusahaan/ }))
    expect(await screen.findByRole('heading', { name: 'Detail entri' })).toBeVisible()
    // The table stays next to the panel.
    expect(screen.getByRole('table')).toBeVisible()
  })

  it('shows the no-access state without the permission', async () => {
    server.use(signedInAs(meFixtures.member))
    renderRoute('/df18/settings/audit')

    expect(await screen.findByText('Tidak ada akses')).toBeVisible()
  })
})

describe('group audit log', () => {
  it('shows group-level entries and filters by company', async () => {
    const api = fakeAuditApi({ pageSize: 10 })
    const user = userEvent.setup()
    const { router } = renderRoute('/group/audit')

    const list = await screen.findByRole('list', { name: 'Entri audit' })
    expect(within(list).getAllByRole('button')).toHaveLength(3)
    expect(within(list).getByText(/Tingkat grup/)).toBeVisible()

    await user.click(screen.getByRole('button', { name: 'Filter' }))
    const sheet = await screen.findByRole('dialog', { name: 'Filter' })
    await user.selectOptions(within(sheet).getByLabelText('Perusahaan'), 'none')
    await user.click(within(sheet).getByRole('button', { name: 'Terapkan' }))

    await waitFor(() => expect(router.state.location.search).toEqual({ company: 'none' }))
    await waitFor(() => expect(api.requests.at(-1)?.get('companyId')).toBe('none'))
    await waitFor(() =>
      expect(
        within(screen.getByRole('list', { name: 'Entri audit' })).getAllByRole('button'),
      ).toHaveLength(1),
    )
  })

  it('shows a company column on desktop', async () => {
    setViewportWidth(1280)
    fakeAuditApi({ pageSize: 10 })
    renderRoute('/group/audit')

    const table = await screen.findByRole('table')
    expect(within(table).getByRole('columnheader', { name: 'Perusahaan' })).toBeVisible()
    expect(within(table).getAllByText('DF18')).toHaveLength(2)
  })
})
