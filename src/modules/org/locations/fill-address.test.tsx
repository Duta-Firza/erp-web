import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { HttpResponse, http } from 'msw'
import { describe, expect, it } from 'vitest'
import type {
  ReverseGeocodeRequest,
  ReverseGeocodeResult,
  WorkLocationList,
} from '@/api/generated/model'
import { ids } from '@/test/fixtures'
import { workLocationFixtures } from '@/test/fixtures/work-locations'
import { problemResponse } from '@/test/msw/handlers'
import { server } from '@/test/msw/server'
import { renderRoute } from '@/test/render'

function listLocations() {
  server.use(
    http.get('/api/v1/work-locations', () =>
      HttpResponse.json<WorkLocationList>({
        data: workLocationFixtures().get(ids.df) ?? [],
        nextCursor: null,
      }),
    ),
  )
}

async function openNewLocation() {
  const user = userEvent.setup()
  renderRoute('/df/settings/locations')
  await user.click(await screen.findByRole('button', { name: 'Tambah lokasi' }))
  const form = await screen.findByRole('dialog', { name: 'Tambah lokasi kerja' })
  return { user, form }
}

describe('"Isi alamat dari pin" (ATT-05)', () => {
  it('fills the address from the pin, rounded coordinates only', async () => {
    listLocations()
    const asked: ReverseGeocodeRequest[] = []
    server.use(
      http.post('/api/v1/geocoding/reverse', async ({ request }) => {
        asked.push((await request.json()) as ReverseGeocodeRequest)
        return HttpResponse.json<ReverseGeocodeResult>({
          address: 'Jl. Jend. Sudirman No. 5, Karet Tengsin, Tanah Abang, Jakarta Pusat',
        })
      }),
    )
    const { user, form } = await openNewLocation()
    const fill = within(form).getByRole('button', { name: 'Isi alamat dari pin' })
    expect(fill).toBeDisabled()

    await user.type(within(form).getByLabelText(/^Lintang/), '-6.2088')
    await user.type(within(form).getByLabelText(/^Bujur/), '106.8456')
    await user.click(fill)
    expect(await within(form).findByDisplayValue(/Jl. Jend. Sudirman No. 5/)).toBeVisible()
    expect(asked).toEqual([{ latitude: -6.2088, longitude: 106.8456 }])
  })

  it('asks to type the address when no provider is available', async () => {
    listLocations()
    server.use(
      http.post('/api/v1/geocoding/reverse', () => problemResponse(503, 'GEOCODING_UNAVAILABLE')),
    )
    const { user, form } = await openNewLocation()
    await user.type(within(form).getByLabelText(/^Lintang/), '-6.2088')
    await user.type(within(form).getByLabelText(/^Bujur/), '106.8456')
    await user.click(within(form).getByRole('button', { name: 'Isi alamat dari pin' }))
    expect(
      await within(form).findByText(
        'Alamat belum bisa dicari otomatis saat ini. Ketik alamatnya, ya.',
      ),
    ).toBeVisible()
  })
})
