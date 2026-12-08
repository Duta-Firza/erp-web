import { screen } from '@testing-library/react'
import { HttpResponse, http } from 'msw'
import { describe, expect, it } from 'vitest'
import type { Problem } from '@/api/generated/model'
import { List } from '@/components/list'
import { server } from '@/test/msw/server'
import { renderWithProviders } from '@/test/render'
import { ServerStatusItem } from './server-status-item'

function renderItem() {
  return renderWithProviders(
    <List>
      <ServerStatusItem />
    </List>,
  )
}

describe('ServerStatusItem', () => {
  it('shows "Terhubung" when the API answers the health check', async () => {
    renderItem()

    expect(screen.getByText('Memeriksa…')).toBeInTheDocument()
    expect(await screen.findByText('Terhubung')).toBeInTheDocument()
    expect(screen.getByText('Semua layanan berjalan normal.')).toBeInTheDocument()
  })

  it('shows "Tidak terhubung" with the translated problem message when the API fails', async () => {
    const problem: Problem = {
      type: '/problems/service-unavailable',
      title: 'Service Unavailable',
      status: 503,
      code: 'SERVICE_UNAVAILABLE',
      detail: 'Maintenance',
      instance: '/api/health',
      requestId: 'abc',
    }
    server.use(
      http.get('/api/health', () =>
        HttpResponse.json(problem, {
          status: 503,
          headers: { 'Content-Type': 'application/problem+json' },
        }),
      ),
    )
    renderItem()

    expect(await screen.findByText('Tidak terhubung')).toBeInTheDocument()
    expect(
      screen.getByText(
        'Layanan sedang tidak tersedia. Datamu aman. Coba lagi beberapa saat lagi, ya.',
      ),
    ).toBeInTheDocument()
  })

  it('explains a network failure', async () => {
    server.use(http.get('/api/health', () => HttpResponse.error()))
    renderItem()

    expect(await screen.findByText('Tidak terhubung')).toBeInTheDocument()
    expect(
      screen.getByText('Server belum bisa dihubungi. Periksa koneksi internetmu, lalu coba lagi.'),
    ).toBeInTheDocument()
  })
})
