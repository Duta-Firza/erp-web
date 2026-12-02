import { screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { renderRoute } from '@/test/render'

describe('routes', () => {
  it.each([
    ['/', 'Beranda'],
    ['/attendance', 'Absensi'],
    ['/requests', 'Pengajuan'],
    ['/approvals', 'Persetujuan'],
    ['/more', 'Lainnya'],
    ['/dev/components', 'Galeri komponen'],
  ])('renders %s inside the app shell', async (path, heading) => {
    renderRoute(path)

    expect(await screen.findByRole('heading', { level: 1, name: heading })).toBeVisible()
    expect(screen.getByRole('main')).toBeInTheDocument()
    expect(screen.getAllByRole('navigation', { name: 'Navigasi utama' }).length).toBeGreaterThan(0)
    expect(document.title).toBe(`${heading} · Duta Firza ERP`)
  })

  it('renders the not-found page inside the shell for an unknown path', async () => {
    renderRoute('/does-not-exist')

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Halaman tidak ditemukan' }),
    ).toBeVisible()
    expect(screen.getByRole('link', { name: 'Kembali ke Beranda' })).toHaveAttribute('href', '/')
    expect(screen.getAllByRole('navigation', { name: 'Navigasi utama' }).length).toBeGreaterThan(0)
  })
})
