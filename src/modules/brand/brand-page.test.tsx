import { screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { biloPoses } from '@/components/bilo/poses'
import { renderWithProviders } from '@/test/render'
import { BrandPage } from './brand-page'

describe('BrandPage (BRD-01)', () => {
  it('shows every section of the brand guideline, without a session', () => {
    renderWithProviders(<BrandPage />)

    expect(screen.getByRole('heading', { level: 1, name: 'Panduan merek' })).toBeVisible()
    for (const section of [
      'Identitas',
      'Makna nama',
      'Kepribadian',
      'Karakter BILO',
      'Pose BILO',
      'Warna',
      'Gaya bahasa',
      'Contoh pemakaian',
      'Nama dan ikon',
    ]) {
      expect(screen.getByRole('region', { name: section })).toBeInTheDocument()
    }
    expect(document.title).toBe('Panduan merek · BILO by Duta Firza')
  })

  it('shows the name, tagline and the four letters', () => {
    renderWithProviders(<BrandPage />)
    const identity = screen.getByRole('region', { name: 'Identitas' })
    expect(within(identity).getByText('BILO by Duta Firza')).toBeVisible()
    expect(within(identity).getByText('Teman kerja andalanmu')).toBeVisible()

    const meaning = screen.getByRole('region', { name: 'Makna nama' })
    for (const area of ['Bisnis', 'Integrasi', 'Layanan', 'Operasional']) {
      expect(within(meaning).getByText(area)).toBeVisible()
    }
  })

  it('lists every registry pose with its identifier', () => {
    renderWithProviders(<BrandPage />)
    const poses = screen.getByRole('region', { name: 'Pose BILO' })
    for (const pose of biloPoses) {
      expect(within(poses).getByText(pose, { selector: 'code' })).toBeVisible()
      expect(poses.querySelector(`svg[data-pose="${pose}"]`)).not.toBeNull()
    }
  })

  it('shows the palette with its hex values and the live components', () => {
    renderWithProviders(<BrandPage />)
    const palette = screen.getByRole('region', { name: 'Warna' })
    for (const hex of ['#102D68', '#12A9D6', '#FFFFFF', '#B9C4D4', '#FFAA28', '#F15C54']) {
      expect(within(palette).getByText(hex)).toBeVisible()
    }
    const usage = screen.getByRole('region', { name: 'Contoh pemakaian' })
    expect(within(usage).getByRole('alert')).toBeVisible()
    expect(within(usage).getByRole('status')).toHaveTextContent('Sebentar ya')
    expect(usage.querySelector('svg[data-pose="security"]')).not.toBeNull()
  })

  it('has the same sections in English', async () => {
    const { i18n } = await import('@/i18n')
    await i18n.changeLanguage('en')
    renderWithProviders(<BrandPage />)
    expect(screen.getByRole('heading', { level: 1, name: 'Brand guidelines' })).toBeVisible()
    expect(screen.getByRole('region', { name: 'Voice and tone' })).toBeInTheDocument()
  })
})
