import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { Button } from '@/components/ui/button'
import { renderWithProviders } from '@/test/render'
import { BiloGreeting } from './bilo-greeting'
import { BiloHero } from './bilo-hero'
import { BiloIllustration, biloSizes } from './bilo-illustration'
import { BiloLoading } from './bilo-loading'
import { BiloSuccess } from './bilo-success'
import { biloPoses } from './poses'

/** Every `url(#…)` in the drawing points at an element inside the same drawing. */
function brokenReferences(svg: SVGSVGElement): string[] {
  const ids = new Set([...svg.querySelectorAll('[id]')].map((element) => element.id))
  const references = [...svg.querySelectorAll('*')].flatMap((element) =>
    ['fill', 'stroke']
      .map((attribute) => element.getAttribute(attribute) ?? '')
      .flatMap((value) => [...value.matchAll(/url\(#([^)]+)\)/g)].map((match) => match[1] ?? '')),
  )
  return references.filter((id) => !ids.has(id))
}

describe('BiloIllustration', () => {
  it.each(biloPoses)('draws the %s pose at every size', (pose) => {
    for (const size of biloSizes) {
      const { container, unmount } = render(<BiloIllustration pose={pose} size={size} />)
      const svg = container.querySelector('svg')
      expect(svg).toHaveAttribute('data-pose', pose)
      expect(svg?.getAttribute('viewBox')).toMatch(/^-?\d+ -?\d+ \d+ \d+$/)
      expect(svg?.querySelectorAll('path, ellipse, circle, rect').length).toBeGreaterThan(10)
      if (svg) expect(brokenReferences(svg)).toEqual([])
      unmount()
    }
  })

  it.each(biloPoses)('keeps the %s pose under the node budget', (pose) => {
    const { container } = render(<BiloIllustration pose={pose} size="lg" />)
    // /dev/brand renders dozens of drawings: each stays under about 300 SVG nodes.
    expect(container.querySelectorAll('svg, svg *').length).toBeLessThan(300)
  })

  it('blurs shadows and glows only from md, with at most two filters', () => {
    for (const size of biloSizes) {
      const { container, unmount } = render(<BiloIllustration pose="welcome" size={size} />)
      const filters = container.querySelectorAll('filter')
      expect(filters.length).toBe(size === 'xs' || size === 'sm' ? 0 : 2)
      expect(container.querySelectorAll('[filter]').length).toBeLessThanOrEqual(filters.length)
      unmount()
    }
  })

  it('is decorative by default', () => {
    const { container } = render(<BiloIllustration pose="welcome" />)
    expect(container.querySelector('svg')).toHaveAttribute('aria-hidden', 'true')
    expect(screen.queryByRole('img')).toBeNull()
  })

  it('becomes an image named by its title', () => {
    render(<BiloIllustration pose="happy" title="BILO merayakan" />)
    expect(screen.getByRole('img', { name: 'BILO merayakan' })).toBeInTheDocument()
  })

  it('gives every drawing its own gradient IDs', () => {
    const { container } = render(
      <>
        <BiloIllustration pose="welcome" />
        <BiloIllustration pose="welcome" />
      </>,
    )
    const ids = [...container.querySelectorAll('[id]')].map((element) => element.id)
    expect(ids.length).toBeGreaterThan(0)
    expect(new Set(ids).size).toBe(ids.length)
  })

  it('moves only in the welcome and loading poses, and only under motion-safe', () => {
    for (const pose of biloPoses) {
      const { container, unmount } = render(<BiloIllustration pose={pose} />)
      const animated = [...container.querySelectorAll('[class*="animate-"]')]
      for (const element of animated) {
        expect(element.getAttribute('class')).toMatch(/motion-safe:animate-bilo-(bob|blink)/)
      }
      expect(animated.length > 0).toBe(pose === 'welcome' || pose === 'loading')
      unmount()
    }
  })
})

describe('BiloLoading', () => {
  it('announces the wait in BILO’s voice', () => {
    renderWithProviders(<BiloLoading />)
    expect(screen.getByRole('status')).toHaveTextContent(
      'Sebentar ya, BILO sedang menyiapkan semuanya.',
    )
  })

  it('fills the screen for the initial loading', () => {
    renderWithProviders(<BiloLoading variant="fullScreen" message="Memuat…" />)
    expect(screen.getByRole('main')).toHaveClass('min-h-dvh')
    expect(screen.getByRole('status')).toHaveTextContent('Memuat…')
  })
})

describe('BiloSuccess', () => {
  it('shows a titled result with its actions', () => {
    renderWithProviders(
      <BiloSuccess
        title="Berhasil! Data kamu sudah tersimpan."
        description="42 karyawan berhasil diimpor."
        actions={<Button>Lihat Karyawan</Button>}
      />,
    )
    const region = screen.getByRole('region', { name: 'Berhasil! Data kamu sudah tersimpan.' })
    expect(region).toHaveTextContent('42 karyawan berhasil diimpor.')
    expect(region.querySelector('svg[data-pose="happy"]')).not.toBeNull()
    expect(screen.getByRole('button', { name: 'Lihat Karyawan' })).toBeVisible()
  })
})

describe('BiloGreeting and BiloHero', () => {
  it('greets with a small BILO and one context line', () => {
    const { container } = renderWithProviders(
      <BiloGreeting greeting="Selamat pagi, Dewi!" subline="Ada 3 pengajuan." />,
    )
    expect(screen.getByText('Selamat pagi, Dewi!')).toBeVisible()
    expect(screen.getByText('Ada 3 pengajuan.')).toBeVisible()
    expect(container.querySelector('svg[data-pose="welcome"]')).not.toBeNull()
    expect(screen.queryByRole('heading')).toBeNull()
  })

  it('shows the hero greeting next to BILO at xl, without a heading', () => {
    const { container } = renderWithProviders(
      <BiloHero pose="welcome" heading="Halo!" text="Masuk untuk melanjutkan." />,
    )
    expect(screen.getByText('Halo!')).toBeVisible()
    expect(container.querySelector('svg[data-pose="welcome"]')).toHaveClass('w-70')
    expect(screen.queryByRole('heading')).toBeNull()
  })
})
