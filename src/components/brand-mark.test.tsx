import { readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { render } from '@testing-library/react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { APP_FULL_NAME } from '@/app/brand'
import { BrandMark, BrandMarkArtwork } from './brand-mark'

// Vitest runs from the project root.
const FAVICON = path.resolve(process.cwd(), 'public/favicon.svg')
const NOTE =
  '<!-- Generated from src/components/brand-mark.tsx: run UPDATE_FAVICON=1 pnpm test brand-mark, then pnpm gen:pwa-assets. -->'

/** public/favicon.svg as the brand mark renders it (fixed gradient IDs, no React). */
function faviconMarkup(): string {
  const svg = renderToStaticMarkup(
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
      <title>{APP_FULL_NAME}</title>
      <BrandMarkArtwork prefix="m" />
    </svg>,
  )
  return `${svg.replace('>', `>${NOTE}`)}\n`
}

describe('BrandMark', () => {
  it('is decorative and draws BILO on Navy', () => {
    const { container } = render(<BrandMark />)
    const svg = container.querySelector('svg')
    expect(svg).toHaveAttribute('aria-hidden', 'true')
    expect(container.querySelector('rect[fill="#102D68"]')).not.toBeNull()
  })

  it('gives every instance its own gradient IDs', () => {
    const { container } = render(
      <>
        <BrandMark />
        <BrandMark />
      </>,
    )
    const ids = [...container.querySelectorAll('[id]')].map((element) => element.id)
    expect(new Set(ids).size).toBe(ids.length)
  })

  it('is the same artwork as public/favicon.svg', () => {
    const expected = faviconMarkup()
    if (process.env.UPDATE_FAVICON) writeFileSync(FAVICON, expected)
    expect(readFileSync(FAVICON, 'utf8')).toBe(expected)
  })
})
