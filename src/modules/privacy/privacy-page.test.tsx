import { act, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it } from 'vitest'
import { i18n } from '@/i18n'
import { lazyNamespaces } from '@/i18n/lazy-namespaces'
import idPrivacy from '@/i18n/locales/id/privacy.json'
import { signedOut } from '@/test/msw/handlers'
import { server } from '@/test/msw/server'
import { renderRoute } from '@/test/render'
import { PRIVACY_NOTICE_VERSION, type PrivacyKey, privacySections } from './privacy-notice'

/** Reads a dotted key from the Indonesian file. */
function lookup(key: string): unknown {
  return key.split('.').reduce<unknown>((node, part) => {
    if (typeof node !== 'object' || node === null) return undefined
    return Reflect.get(node, part)
  }, idPrivacy)
}

function keysOfNotice(): PrivacyKey[] {
  return privacySections.flatMap((section) => [
    section.title,
    ...section.blocks.flatMap((block) => {
      if (block.kind === 'paragraph') return [block.text]
      if (block.kind === 'list') return [...block.items]
      return block.items.flatMap((item) => [item.term, item.text])
    }),
  ])
}

afterEach(async () => {
  await act(() => i18n.changeLanguage('id'))
})

describe('privacy notice content (OPS-05)', () => {
  it('has the eleven sections of the spec, each with a unique anchor', () => {
    expect(privacySections.map((section) => section.id)).toEqual([
      'who-we-are',
      'data',
      'purposes',
      'legal-basis',
      'retention',
      'access',
      'third-parties',
      'rights',
      'security',
      'contact',
      'changes',
    ])
  })

  it('refers only to strings that exist, and uses every string of the sections', () => {
    const used = keysOfNotice()
    for (const key of used) expect(typeof lookup(key), key).toBe('string')
    const sections = Object.entries(idPrivacy.sections).flatMap(([id, section]) =>
      Object.entries(section).flatMap(([key, value]) =>
        typeof value === 'string'
          ? [`sections.${id}.${key}`]
          : Object.keys(value).map((part) => `sections.${id}.${key}.${part}`),
      ),
    )
    expect([...used].sort()).toEqual(sections.sort())
  })

  it('is a lazy namespace, not in the bundled resources', () => {
    expect(lazyNamespaces).toContain('privacy')
  })
})

describe('PrivacyPage (OPS-05)', () => {
  it('can be read without a session, with its version, date and contents', async () => {
    server.use(signedOut)
    renderRoute('/privacy')

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Kebijakan privasi' }),
    ).toBeVisible()
    expect(
      await screen.findByText(`Versi ${PRIVACY_NOTICE_VERSION} · Berlaku sejak 8 Desember 2026`),
    ).toBeVisible()
    const contents = screen.getByRole('navigation', { name: 'Daftar isi' })
    const links = within(contents).getAllByRole('link')
    expect(links).toHaveLength(11)
    expect(links[0]).toHaveAttribute('href', '#who-we-are')
    expect(links[0]).toHaveTextContent('Siapa kami')
    expect(
      screen.getByRole('heading', { level: 2, name: '8. Hakmu dan cara mengajukannya' }),
    ).toBeVisible()
    expect(screen.getByText(/paling lambat 3 × 24 jam/)).toBeVisible()
    expect(document.title).toBe('Kebijakan privasi · BILO by Duta Firza')
  })

  it('switches to English with the language switch', async () => {
    server.use(signedOut)
    renderRoute('/privacy')
    await screen.findByText(/Berlaku sejak/)

    await userEvent.click(screen.getByRole('radio', { name: 'English' }))

    expect(await screen.findByRole('heading', { level: 1, name: 'Privacy policy' })).toBeVisible()
    expect(await screen.findByText(/In effect since 8 December 2026/)).toBeVisible()
    expect(screen.getByRole('heading', { level: 2, name: '1. Who we are' })).toBeVisible()
  })

  it('works signed in too, outside the app shell', async () => {
    renderRoute('/privacy')
    expect(await screen.findByText(/Berlaku sejak/)).toBeVisible()
    expect(screen.queryByRole('navigation', { name: 'Navigasi utama' })).not.toBeInTheDocument()
  })
})
