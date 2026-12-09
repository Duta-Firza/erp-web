import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { HttpResponse, http } from 'msw'
import { describe, expect, it } from 'vitest'
import type { Company } from '@/api/generated/model'
import { companyFixtures, ids, meFixtures } from '@/test/fixtures'
import { setViewportWidth } from '@/test/media'
import { problemResponse, signedInAs } from '@/test/msw/handlers'
import { server } from '@/test/msw/server'
import { renderRoute } from '@/test/render'

/**
 * The mobile top app bar. jsdom applies no CSS, so the content header (hidden below 768 px) is a
 * banner too; the top app bar comes first.
 */
function topAppBar() {
  const [banner] = screen.getAllByRole('banner')
  if (!banner) throw new Error('top app bar not found')
  return banner
}

function captureCompanyHeaders() {
  const headers: (string | null)[] = []
  server.use(
    http.get('/api/v1/company', ({ request }) => {
      const id = request.headers.get('X-Company-Id')
      headers.push(id)
      const company = companyFixtures().find((candidate) => candidate.id === id)
      return company
        ? HttpResponse.json<Company>(company)
        : problemResponse(403, 'TENANT_FORBIDDEN')
    }),
  )
  return headers
}

describe('company switcher', () => {
  it('shows the active company in the top app bar and switches with a bottom sheet', async () => {
    server.use(signedInAs(meFixtures.companyAdmin))
    const user = userEvent.setup()
    const { router } = renderRoute('/df18/attendance')
    await screen.findByRole('heading', { level: 1, name: 'Absensi' })

    await user.click(within(topAppBar()).getByRole('button', { name: /Ganti perusahaan/ }))
    const sheet = await screen.findByRole('dialog', { name: 'Ganti perusahaan' })
    const options = within(sheet).getAllByRole('button', { name: /Duta Firza/ })
    expect(options.map((option) => option.textContent)).toEqual([
      expect.stringContaining('DF · Admin HR'),
      expect.stringContaining('DF18 · Admin Perusahaan'),
    ])
    expect(options[1]).toHaveAttribute('aria-current', 'true')

    await user.click(options[0] as HTMLElement)

    await waitFor(() => expect(router.state.location.pathname).toBe('/df/attendance'))
    expect(within(topAppBar()).getByRole('button', { name: /DF\b/ })).toBeVisible()
  })

  it('opens a popover from the sidebar header on desktop', async () => {
    setViewportWidth(1280)
    server.use(signedInAs(meFixtures.companyAdmin))
    const user = userEvent.setup()
    const { router } = renderRoute('/df18')
    await screen.findByRole('heading', { level: 1, name: 'Beranda' })

    const sidebar = document.querySelector('aside') as HTMLElement
    await user.click(within(sidebar).getByRole('button', { name: /Ganti perusahaan/ }))
    await user.click(await screen.findByRole('button', { name: /^Duta Firza\s*DF · Admin HR/ }))

    await waitFor(() => expect(router.state.location.pathname).toBe('/df'))
  })
})

describe('tenant context', () => {
  it('sends the company of the URL as X-Company-Id and refetches after a switch', async () => {
    const headers = captureCompanyHeaders()
    server.use(signedInAs(meFixtures.companyAdmin))
    const user = userEvent.setup()
    renderRoute('/df18/settings/company')

    expect(await screen.findByText('PT Duta Firza Delapan Belas')).toBeVisible()
    expect(headers).toEqual([ids.df18])

    await user.click(within(topAppBar()).getByRole('button', { name: /Ganti perusahaan/ }))
    await user.click(
      within(await screen.findByRole('dialog')).getByRole('button', { name: /DF · Admin HR/ }),
    )

    // The cached DF18 profile is dropped: DF's own is loaded with DF's ID.
    expect(await screen.findByText('PT Duta Firza')).toBeVisible()
    expect(screen.queryByText('PT Duta Firza Delapan Belas')).toBeNull()
    expect(headers).toEqual([ids.df18, ids.df])
  })

  it('sends no X-Company-Id in the group area', async () => {
    let header: string | null | undefined
    server.use(
      http.get('/api/v1/group/settings', ({ request }) => {
        header = request.headers.get('X-Company-Id')
        return problemResponse(403, 'FORBIDDEN')
      }),
    )
    const first = renderRoute('/df18')
    await screen.findByRole('heading', { level: 1, name: 'Beranda' })
    first.unmount()

    renderRoute('/group/settings')
    await screen.findByText('Tidak ada akses')
    expect(header).toBeNull()
  })
})

describe('my company', () => {
  it('shows the active company read-only, without links to the group area', async () => {
    server.use(signedInAs(meFixtures.companyAdmin))
    renderRoute('/df18/settings/company')

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Profil perusahaan' }),
    ).toBeVisible()
    expect(await screen.findByText('PT Duta Firza Delapan Belas')).toBeVisible()
    expect(screen.queryByRole('button', { name: 'Ubah' })).toBeNull()
  })

  it('is linked from the More page of a company admin', async () => {
    server.use(signedInAs(meFixtures.companyAdmin))
    renderRoute('/df18/more')

    await screen.findByRole('heading', { level: 1, name: 'Lainnya' })
    expect(
      within(screen.getByRole('main')).getByRole('link', { name: /Profil perusahaan/ }),
    ).toHaveAttribute('href', '/df18/settings/company')
  })

  it('shows the no-access state when the API refuses', async () => {
    server.use(
      signedInAs(meFixtures.companyAdmin),
      http.get('/api/v1/company', () => problemResponse(403, 'FORBIDDEN')),
    )
    renderRoute('/df18/settings/company')

    expect(await screen.findByText('Tidak ada akses')).toBeVisible()
  })
})
