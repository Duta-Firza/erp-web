import type { Breadcrumb, ErrorEvent } from '@sentry/react'
import { describe, expect, it } from 'vitest'
import { maskText, pathOfUrl, scrubBreadcrumb, scrubEvent, stripUrl } from './monitoring-scrub'

const routeIdOf = (path: string) =>
  path === '/df/attendance' ? '/_app/$company/attendance/' : undefined

describe('maskText', () => {
  it('masks emails, Indonesian phones, coordinates, Bearer values and long tokens', () => {
    expect(maskText('mail dewi.lestari@example.co.id now')).toBe('mail [email] now')
    expect(maskText('call +62 812-3456-7890 or 081234567890')).toBe('call [phone] or [phone]')
    expect(maskText('at -6.200123, 106.816667')).toBe('at [coords]')
    expect(maskText('Authorization: Bearer abc.def-ghi')).toBe('Authorization: Bearer [token]')
    expect(maskText(`token ${'a'.repeat(40)}`)).toBe('token [token]')
  })

  it('keeps UUIDs, which are opaque IDs', () => {
    const id = '01938000-0000-7000-8000-000000000011'
    expect(maskText(`user ${id}`)).toBe(`user ${id}`)
  })
})

describe('URLs', () => {
  it('drop the query string and the fragment', () => {
    expect(stripUrl('https://bilo.test/reset-password?token=abc#x')).toBe(
      'https://bilo.test/reset-password',
    )
    expect(pathOfUrl('https://bilo.test/help?q=absen')).toBe('/help')
    expect(pathOfUrl('https://bilo.test/activate#token=secret')).toBe('/activate')
    expect(pathOfUrl('/df?x=1')).toBe('/df')
  })
})

describe('scrubBreadcrumb', () => {
  it('drops console and DOM breadcrumbs', () => {
    expect(scrubBreadcrumb({ category: 'console', message: 'hi' })).toBeNull()
    expect(scrubBreadcrumb({ category: 'ui.click', message: 'button "Setujui Andi"' })).toBeNull()
  })

  it('keeps only the method, path and status of a fetch', () => {
    const crumb: Breadcrumb = {
      category: 'fetch',
      data: {
        method: 'GET',
        url: 'https://bilo.test/api/v1/employees?query=dewi',
        status_code: 200,
        request_body_size: 10,
      },
    }
    expect(scrubBreadcrumb(crumb)?.data).toEqual({
      method: 'GET',
      url: '/api/v1/employees',
      status_code: 200,
    })
  })

  it('names navigation by route ID', () => {
    const crumb: Breadcrumb = {
      category: 'navigation',
      data: { from: '/df/attendance?day=2026-12-01', to: '/help?q=absen#top' },
    }
    expect(scrubBreadcrumb(crumb, routeIdOf)?.data).toEqual({
      from: '/_app/$company/attendance/',
      to: '/help',
    })
  })
})

describe('scrubEvent', () => {
  it('removes everything that could identify a person', () => {
    const event: ErrorEvent = {
      type: undefined,
      message: 'failed for rina@example.test',
      request: {
        url: 'https://bilo.test/df/attendance?search=Andi#token=abc',
        headers: { Cookie: 'erp_session=secret', 'User-Agent': 'x' },
        cookies: { erp_session: 'secret' },
        query_string: 'search=Andi',
      },
      user: { id: 'u-1', email: 'rina@example.test', username: 'rina', ip_address: '1.2.3.4' },
      exception: {
        values: [
          {
            type: 'Error',
            value: 'Could not save 081234567890',
            stacktrace: {
              frames: [{ abs_path: 'https://bilo.test/assets/index.js?v=1', filename: 'index.js' }],
            },
          },
        ],
      },
      breadcrumbs: [
        { category: 'console', message: 'debug' },
        { category: 'navigation', data: { from: '/login?redirect=%2Fdf', to: '/df/attendance' } },
      ],
      extra: { note: 'call +6281234567890', nested: { email: 'andi@example.test' } },
      tags: { source: 'react', name: 'Andi Pratama', route: 'x' },
      contexts: { browser: { name: 'Chrome' }, customer: { form: 'Dewi' } },
    }

    const scrubbed = scrubEvent(event, routeIdOf)
    const text = JSON.stringify(scrubbed)

    expect(scrubbed.request).toEqual({ url: '/df/attendance' })
    expect(scrubbed.transaction).toBe('/_app/$company/attendance/')
    expect(scrubbed.tags).toEqual({ source: 'react', route: '/_app/$company/attendance/' })
    expect(scrubbed.user).toEqual({ id: 'u-1' })
    expect(scrubbed.message).toBe('failed for [email]')
    expect(scrubbed.exception?.values?.[0]?.value).toBe('Could not save [phone]')
    expect(scrubbed.exception?.values?.[0]?.stacktrace?.frames?.[0]?.abs_path).toBe(
      'https://bilo.test/assets/index.js',
    )
    expect(scrubbed.breadcrumbs).toHaveLength(1)
    expect(scrubbed.contexts).toEqual({ browser: { name: 'Chrome' } })
    for (const secret of ['rina@', 'andi@', 'Andi', 'secret', 'search=', 'token=', '0812', '+62']) {
      expect(text, secret).not.toContain(secret)
    }
  })
})
