import { screen, waitFor } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { meFixtures } from '@/test/fixtures'
import { signedInAs } from '@/test/msw/handlers'
import { server } from '@/test/msw/server'
import { renderRoute } from '@/test/render'

describe('routes', () => {
  it.each([
    ['/df', 'Beranda'],
    ['/df/attendance', 'Absensi'],
    ['/df/requests', 'Pengajuan'],
    ['/df/approvals', 'Persetujuan'],
    ['/df/more', 'Lainnya'],
    ['/dev/components', 'Galeri komponen'],
    ['/dev/brand', 'Panduan merek'],
  ])('renders %s inside the app shell', async (path, heading) => {
    renderRoute(path)

    expect(await screen.findByRole('heading', { level: 1, name: heading })).toBeVisible()
    expect(screen.getByRole('main')).toBeInTheDocument()
    expect(screen.getAllByRole('navigation', { name: 'Navigasi utama' }).length).toBeGreaterThan(0)
    expect(document.title).toBe(`${heading} · BILO by Duta Firza`)
  })

  it('renders the not-found page inside the shell for an unknown path', async () => {
    const { container } = renderRoute('/does-not-exist')

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Halaman tidak ditemukan' }),
    ).toBeVisible()
    // BILO searches, at `sm`, beside the text that carries the meaning.
    expect(container.querySelector('svg[data-pose="search"]')).toHaveAttribute(
      'aria-hidden',
      'true',
    )
    expect(screen.getByRole('link', { name: 'Kembali ke Beranda' })).toHaveAttribute('href', '/')
    expect(screen.getAllByRole('navigation', { name: 'Navigasi utama' }).length).toBeGreaterThan(0)
  })
})

describe('company context', () => {
  it('normalises the company code in the URL to lower case', async () => {
    const { router } = renderRoute('/DF18/attendance?x=1')

    expect(await screen.findByRole('heading', { level: 1, name: 'Absensi' })).toBeVisible()
    expect(router.state.location.pathname).toBe('/df18/attendance')
  })

  it('remembers the company for the next visit to /', async () => {
    const first = renderRoute('/df18')
    await screen.findByRole('heading', { level: 1, name: 'Beranda' })
    first.unmount()

    const { router } = renderRoute('/')
    await waitFor(() => expect(router.state.location.pathname).toBe('/df18'))
  })

  it('shows the company picker at / for a user with several companies', async () => {
    renderRoute('/')

    expect(await screen.findByRole('heading', { level: 1, name: 'Pilih perusahaan' })).toBeVisible()
    expect(screen.getByRole('link', { name: /Duta Firza 18/ })).toHaveAttribute('href', '/df18')
  })

  it('opens the only company from /', async () => {
    server.use(signedInAs(meFixtures.member))
    const { router } = renderRoute('/')

    await waitFor(() => expect(router.state.location.pathname).toBe('/df18'))
  })

  it('shows the "no company yet" state to a user without companies', async () => {
    server.use(signedInAs(meFixtures.employee))
    renderRoute('/')

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Belum ada perusahaan' }),
    ).toBeVisible()
    expect(screen.getByRole('button', { name: 'Keluar' })).toBeVisible()
  })

  it('shows the no-access page for a company the user cannot open', async () => {
    server.use(signedInAs(meFixtures.member))
    renderRoute('/df/attendance')

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Tidak ada akses ke perusahaan ini' }),
    ).toBeVisible()
    expect(screen.getByRole('link', { name: 'Ganti perusahaan' })).toHaveAttribute('href', '/')
  })

  it('shows the not-found page for an unknown company to a super admin', async () => {
    renderRoute('/xyz')

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Perusahaan tidak ditemukan' }),
    ).toBeVisible()
  })
})
