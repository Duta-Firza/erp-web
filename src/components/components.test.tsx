import { act, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { renderWithProviders } from '@/test/render'
import { ConfirmSheet } from './confirm-sheet'
import { ErrorState } from './error-state'
import { FormField } from './form-field'
import { OfflineBanner } from './offline-banner'
import { ResponsiveDialog } from './responsive-dialog'
import { StatusBadge } from './status-badge'
import { Button } from './ui/button'
import { Input } from './ui/input'
import { NativeSelect, NativeSelectOption } from './ui/native-select'

describe('FormField', () => {
  it('labels the control and attaches the help text and the error to it', () => {
    renderWithProviders(
      <FormField label="Tanggal mulai" description="Bantuan" error="Wajib di masa depan" required>
        <Input type="date" />
      </FormField>,
    )

    const input = screen.getByLabelText(/Tanggal mulai/)
    expect(input).toHaveAttribute('aria-invalid', 'true')
    expect(input).toHaveAttribute('aria-required', 'true')
    expect(input).toHaveAccessibleDescription('Bantuan Wajib di masa depan')
    expect(input).toHaveAccessibleErrorMessage('Wajib di masa depan')
    expect(screen.getByText('(wajib diisi)')).toHaveClass('sr-only')
  })

  it('passes the id to a native select, not to its wrapper', () => {
    renderWithProviders(
      <FormField label="Jenis cuti">
        <NativeSelect>
          <NativeSelectOption value="annual">Cuti tahunan</NativeSelectOption>
        </NativeSelect>
      </FormField>,
    )

    expect(screen.getByLabelText('Jenis cuti').tagName).toBe('SELECT')
    expect(screen.getByLabelText('Jenis cuti')).not.toHaveAttribute('aria-invalid')
  })
})

describe('StatusBadge', () => {
  it('pairs the colour with a visible label and a decorative icon', () => {
    renderWithProviders(<StatusBadge status="success">Disetujui</StatusBadge>)

    const badge = screen.getByText('Disetujui')
    expect(badge).toHaveAttribute('data-status', 'success')
    expect(badge.querySelector('svg')).toHaveAttribute('aria-hidden', 'true')
  })
})

describe('ConfirmSheet', () => {
  it('confirms only when the user accepts', async () => {
    const user = userEvent.setup()
    const onConfirm = vi.fn()
    renderWithProviders(
      <ConfirmSheet
        title="Batalkan pengajuan ini?"
        description="Tidak dapat dikembalikan."
        confirmLabel="Ya, batalkan"
        destructive
        onConfirm={onConfirm}
        trigger={<Button>Batalkan pengajuan</Button>}
      />,
    )

    await user.click(screen.getByRole('button', { name: 'Batalkan pengajuan' }))
    expect(
      await screen.findByRole('alertdialog', { name: 'Batalkan pengajuan ini?' }),
    ).toBeVisible()
    await user.click(screen.getByRole('button', { name: 'Batal' }))
    expect(onConfirm).not.toHaveBeenCalled()

    await user.click(screen.getByRole('button', { name: 'Batalkan pengajuan' }))
    await user.click(await screen.findByRole('button', { name: 'Ya, batalkan' }))
    expect(onConfirm).toHaveBeenCalledOnce()
  })
})

describe('ResponsiveDialog', () => {
  it('opens with its title and description, and closes with the translated close button', async () => {
    const user = userEvent.setup()
    renderWithProviders(
      <ResponsiveDialog
        title="Detail pengajuan"
        description="Ringkasan"
        trigger={<Button>Buka</Button>}
      >
        <p>Isi</p>
      </ResponsiveDialog>,
    )

    await user.click(screen.getByRole('button', { name: 'Buka' }))
    const dialog = await screen.findByRole('dialog', { name: 'Detail pengajuan' })
    expect(dialog).toHaveAccessibleDescription('Ringkasan')

    await user.click(screen.getByRole('button', { name: 'Tutup' }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })
})

describe('ErrorState', () => {
  it('announces the error and offers a retry', async () => {
    const user = userEvent.setup()
    const onRetry = vi.fn()
    renderWithProviders(<ErrorState onRetry={onRetry} />)

    expect(screen.getByRole('alert')).toHaveTextContent('Terjadi kesalahan')
    await user.click(screen.getByRole('button', { name: 'Coba lagi' }))
    expect(onRetry).toHaveBeenCalledOnce()
  })
})

describe('OfflineBanner', () => {
  it('appears when the browser goes offline and disappears when it is back', () => {
    const onLine = vi.spyOn(window.navigator, 'onLine', 'get').mockReturnValue(true)
    renderWithProviders(<OfflineBanner />)
    expect(screen.queryByText(/Anda sedang offline/)).not.toBeInTheDocument()

    onLine.mockReturnValue(false)
    act(() => {
      window.dispatchEvent(new Event('offline'))
    })
    expect(screen.getByRole('status')).toHaveTextContent('Anda sedang offline')

    onLine.mockReturnValue(true)
    act(() => {
      window.dispatchEvent(new Event('online'))
    })
    expect(screen.queryByText(/Anda sedang offline/)).not.toBeInTheDocument()
  })
})
