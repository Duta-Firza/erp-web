import { screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { renderRoute } from '@/test/render'

describe('routes', () => {
  it('renders the home page at /', async () => {
    renderRoute('/')

    expect(await screen.findByRole('heading', { level: 1, name: 'Selamat datang' })).toBeVisible()
    expect(screen.getByRole('main')).toBeInTheDocument()
  })

  it('renders the not-found page for an unknown path', async () => {
    renderRoute('/does-not-exist')

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Halaman tidak ditemukan' }),
    ).toBeVisible()
    expect(screen.getByRole('link', { name: 'Kembali ke Beranda' })).toHaveAttribute('href', '/')
  })
})
