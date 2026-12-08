import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { renderWithProviders } from '@/test/render'
import { ConsentSheet, LocationHelpSheet, LowAccuracySheet, NoteSheet } from './clock-sheets'

describe('LowAccuracySheet', () => {
  it('shows the accuracy and offers to try again or send anyway', async () => {
    const user = userEvent.setup()
    const onRetry = vi.fn()
    const onSendAnyway = vi.fn()
    renderWithProviders(
      <LowAccuracySheet
        open
        onOpenChange={() => {}}
        accuracyM={249.6}
        thresholdM={100}
        onRetry={onRetry}
        onSendAnyway={onSendAnyway}
      />,
    )

    expect(screen.getByRole('dialog', { name: 'Akurasi lokasi ±250 m' })).toBeVisible()
    await user.click(screen.getByRole('button', { name: 'Coba lagi' }))
    await user.click(screen.getByRole('button', { name: 'Tetap kirim' }))
    expect(onRetry).toHaveBeenCalledOnce()
    expect(onSendAnyway).toHaveBeenCalledOnce()
  })
})

describe('LocationHelpSheet', () => {
  it('explains a denied permission with steps for Android and iPhone', () => {
    renderWithProviders(
      <LocationHelpSheet open onOpenChange={() => {}} reason="denied" requireLocation />,
    )
    const sheet = screen.getByRole('dialog', { name: 'Izinkan akses lokasi' })
    expect(sheet).toHaveAccessibleDescription(/Akses lokasi untuk aplikasi ini ditolak/)
    expect(screen.getByText(/absenmu belum dikirim/)).toBeVisible()
    expect(screen.getByRole('heading', { name: 'Android (Chrome)' })).toBeVisible()
    expect(screen.getByRole('heading', { name: 'iPhone (Safari)' })).toBeVisible()
    expect(screen.getAllByRole('listitem')).toHaveLength(8)
  })

  it('says the event went without a location when the company allows it', () => {
    renderWithProviders(
      <LocationHelpSheet open onOpenChange={() => {}} reason="timeout" requireLocation={false} />,
    )
    expect(screen.getByText(/dikirim tanpa lokasi/)).toBeVisible()
  })
})

describe('ConsentSheet', () => {
  it('explains what is collected, for how long, and records the consent', async () => {
    const user = userEvent.setup()
    const onAccept = vi.fn()
    renderWithProviders(
      <ConsentSheet
        open
        onOpenChange={() => {}}
        retentionDays={365}
        pending={false}
        onAccept={onAccept}
      />,
    )
    expect(screen.getByText('Apa yang dicatat')).toBeVisible()
    expect(screen.getByText(/disimpan selama 365 hari/)).toBeVisible()
    // The full notice (OPS-05) opens in a new tab, so the clock-in in progress is kept.
    const privacy = screen.getByRole('link', { name: 'Kebijakan privasi' })
    expect(privacy).toHaveAttribute('href', '/privacy')
    expect(privacy).toHaveAttribute('target', '_blank')
    await user.click(screen.getByRole('button', { name: 'Saya mengerti' }))
    expect(onAccept).toHaveBeenCalledOnce()
  })
})

describe('NoteSheet', () => {
  it('asks for a required note before sending', async () => {
    const user = userEvent.setup()
    const onSubmit = vi.fn()
    renderWithProviders(
      <NoteSheet
        open
        onOpenChange={() => {}}
        required
        flagsLabel="Di luar lokasi kerja"
        initialNote=""
        onSubmit={onSubmit}
      />,
    )
    expect(screen.getByRole('dialog', { name: 'Catatan wajib diisi' })).toHaveAccessibleDescription(
      /Di luar lokasi kerja/,
    )
    await user.click(screen.getByRole('button', { name: 'Kirim absen' }))
    expect(onSubmit).not.toHaveBeenCalled()
    expect(screen.getByText('Catatan wajib diisi.')).toBeVisible()

    await user.type(screen.getByRole('textbox', { name: /^Catatan/ }), '  Kunjungan klien  ')
    await user.click(screen.getByRole('button', { name: 'Kirim absen' }))
    expect(onSubmit).toHaveBeenCalledWith('Kunjungan klien')
  })

  it('keeps an optional note and counts its characters', async () => {
    const user = userEvent.setup()
    const onSubmit = vi.fn()
    renderWithProviders(
      <NoteSheet
        open
        onOpenChange={() => {}}
        required={false}
        initialNote="Rapat"
        onSubmit={onSubmit}
      />,
    )
    expect(screen.getByText('5/500 karakter')).toBeVisible()
    await user.click(screen.getByRole('button', { name: 'Simpan catatan' }))
    expect(onSubmit).toHaveBeenCalledWith('Rapat')
  })
})
