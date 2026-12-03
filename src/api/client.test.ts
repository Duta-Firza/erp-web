import { HttpResponse, http } from 'msw'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { changeLanguage } from '@/i18n'
import { server } from '@/test/msw/server'
import { apiDownload, apiFetch, fileNameOf, setCompanyIdProvider } from './client'
import { getHealth } from './generated/endpoints/health/health'
import type { Problem } from './generated/model'
import { ApiProblem, isApiProblem, parseRetryAfter } from './problem'

const problem: Problem = {
  type: '/problems/forbidden',
  title: 'Forbidden',
  status: 403,
  code: 'FORBIDDEN',
  detail: 'You cannot do this.',
  instance: '/api/v1/things',
  requestId: '01J0000000000000000000000',
}

function captureRequests(path: string, respond: () => Response = () => HttpResponse.json({})) {
  const requests: Request[] = []
  server.use(
    http.all(path, ({ request }) => {
      requests.push(request.clone())
      return respond()
    }),
  )
  return requests
}

afterEach(() => {
  setCompanyIdProvider(undefined)
})

describe('apiFetch', () => {
  it('calls the generated endpoint on the same origin and returns the parsed body', async () => {
    const requests = captureRequests('/api/health', () => HttpResponse.json({ status: 'ok' }))

    await expect(getHealth()).resolves.toEqual({ status: 'ok' })
    expect(new URL(requests[0]?.url ?? '').origin).toBe(window.location.origin)
    expect(requests[0]?.method).toBe('GET')
  })

  it('sends credentials, JSON accept headers, the language and a fresh UUIDv7 request ID', async () => {
    const requests = captureRequests('/api/echo')
    const fetchSpy = vi.spyOn(globalThis, 'fetch')
    await changeLanguage('en')

    await apiFetch('/api/echo')
    await apiFetch('/api/echo')

    const [first, second] = requests
    expect(fetchSpy.mock.calls[0]?.[1]?.credentials).toBe('include')
    expect(first?.headers.get('accept')).toBe('application/json, application/problem+json')
    expect(first?.headers.get('accept-language')).toBe('en')
    const uuidv7 = /^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/
    expect(first?.headers.get('x-request-id')).toMatch(uuidv7)
    expect(second?.headers.get('x-request-id')).toMatch(uuidv7)
    expect(first?.headers.get('x-request-id')).not.toBe(second?.headers.get('x-request-id'))
  })

  it('adds X-Company-Id only once the tenant context registers a provider', async () => {
    const requests = captureRequests('/api/echo')

    await apiFetch('/api/echo')
    setCompanyIdProvider(() => '0190a1b2-0000-7000-8000-000000000001')
    await apiFetch('/api/echo')

    expect(requests[0]?.headers.has('x-company-id')).toBe(false)
    expect(requests[1]?.headers.get('x-company-id')).toBe('0190a1b2-0000-7000-8000-000000000001')
  })

  it('sends JSON bodies with a JSON content type', async () => {
    const requests = captureRequests('/api/echo')

    await apiFetch('/api/echo', { method: 'POST', body: JSON.stringify({ reason: 'Sakit' }) })

    expect(requests[0]?.headers.get('content-type')).toBe('application/json')
    await expect(requests[0]?.json()).resolves.toEqual({ reason: 'Sakit' })
  })

  it('returns undefined for 204 No Content', async () => {
    server.use(http.delete('/api/echo', () => new HttpResponse(null, { status: 204 })))

    await expect(apiFetch('/api/echo', { method: 'DELETE' })).resolves.toBeUndefined()
  })

  it('throws an ApiProblem with the problem document for problem+json errors', async () => {
    server.use(
      http.get('/api/echo', () =>
        HttpResponse.json(problem, {
          status: 403,
          headers: { 'Content-Type': 'application/problem+json' },
        }),
      ),
    )

    const error = await apiFetch('/api/echo').catch((caught: unknown) => caught)

    expect(isApiProblem(error)).toBe(true)
    expect(error).toBeInstanceOf(ApiProblem)
    expect(error).toMatchObject({ status: 403, code: 'FORBIDDEN', requestId: problem.requestId })
    expect((error as ApiProblem).problem).toEqual(problem)
    expect((error as ApiProblem).message).toBe('You cannot do this.')
  })

  it('reads Retry-After into retryAfterSeconds', async () => {
    server.use(
      http.get('/api/echo', () =>
        HttpResponse.json(
          { ...problem, status: 429, code: 'TOO_MANY_ATTEMPTS' },
          {
            status: 429,
            headers: { 'Content-Type': 'application/problem+json', 'Retry-After': '900' },
          },
        ),
      ),
    )

    const error = await apiFetch('/api/echo').catch((caught: unknown) => caught)

    expect((error as ApiProblem).retryAfterSeconds).toBe(900)
  })

  it('keeps fields beyond Problem in the body (for example readiness checks)', async () => {
    const readiness = {
      ...problem,
      status: 503,
      code: 'NOT_READY',
      checks: { database: { status: 'down', latencyMs: 5 }, redis: { status: 'up', latencyMs: 1 } },
    }
    server.use(
      http.get('/api/health/ready', () =>
        HttpResponse.json(readiness, {
          status: 503,
          headers: { 'Content-Type': 'application/problem+json' },
        }),
      ),
    )

    const error = await apiFetch('/api/health/ready').catch((caught: unknown) => caught)

    expect((error as ApiProblem).code).toBe('NOT_READY')
    expect((error as ApiProblem).body).toMatchObject({ checks: { database: { status: 'down' } } })
  })

  it('turns an error without a problem document (a proxy 502 page) into UNEXPECTED_RESPONSE', async () => {
    server.use(http.get('/api/echo', () => new HttpResponse('Bad Gateway', { status: 502 })))

    const error = await apiFetch('/api/echo').catch((caught: unknown) => caught)

    expect(error).toMatchObject({ status: 502, code: 'UNEXPECTED_RESPONSE' })
    expect((error as ApiProblem).body).toBe('Bad Gateway')
  })

  it('turns a network failure into NETWORK_ERROR with status 0', async () => {
    server.use(http.get('/api/echo', () => HttpResponse.error()))

    const error = await apiFetch('/api/echo').catch((caught: unknown) => caught)

    expect(error).toMatchObject({ status: 0, code: 'NETWORK_ERROR' })
    expect((error as ApiProblem).requestId).toMatch(/^[0-9a-f-]{36}$/)
  })

  it('rethrows aborts unchanged, so React Query can cancel requests', async () => {
    server.use(http.get('/api/echo', () => HttpResponse.json({})))
    const controller = new AbortController()
    controller.abort()

    const error = await apiFetch('/api/echo', { signal: controller.signal }).catch(
      (caught: unknown) => caught,
    )

    expect(isApiProblem(error)).toBe(false)
    expect(error).toMatchObject({ name: 'AbortError' })
  })
})

describe('parseRetryAfter', () => {
  it('reads delay seconds and HTTP dates, and ignores invalid values', () => {
    const now = Date.parse('2026-12-02T01:00:00Z')
    expect(parseRetryAfter('120', now)).toBe(120)
    expect(parseRetryAfter('Wed, 02 Dec 2026 01:15:00 GMT', now)).toBe(900)
    expect(parseRetryAfter('Wed, 02 Dec 2026 00:00:00 GMT', now)).toBe(0)
    expect(parseRetryAfter(null, now)).toBeUndefined()
    expect(parseRetryAfter('soon', now)).toBeUndefined()
  })
})

describe('apiDownload', () => {
  afterEach(() => setCompanyIdProvider(undefined))

  it('returns the bytes and the file name, with the tenant header', async () => {
    const bytes = new Uint8Array([0x50, 0x4b, 0x03, 0x04, 0xff])
    const requests = captureRequests(
      '/api/v1/files/report',
      () =>
        new HttpResponse(bytes, {
          headers: {
            'Content-Type': 'application/octet-stream',
            'Content-Disposition': `attachment; filename="report.xlsx"; filename*=UTF-8''laporan%20impor.xlsx`,
          },
        }),
    )
    setCompanyIdProvider(() => 'company-1')
    const { blob, fileName } = await apiDownload('/api/v1/files/report')
    expect(new Uint8Array(await blob.arrayBuffer())).toEqual(bytes)
    expect(fileName).toBe('laporan impor.xlsx')
    expect(requests[0]?.headers.get('X-Company-Id')).toBe('company-1')
  })

  it('throws the problem of an error response', async () => {
    captureRequests('/api/v1/files/report', () =>
      HttpResponse.json(problem, {
        status: 403,
        headers: { 'Content-Type': 'application/problem+json' },
      }),
    )
    await expect(apiDownload('/api/v1/files/report')).rejects.toMatchObject({ code: 'FORBIDDEN' })
  })

  it('reads plain and missing file names', () => {
    expect(fileNameOf('attachment; filename="template.csv"')).toBe('template.csv')
    expect(fileNameOf('attachment; filename=template.csv')).toBe('template.csv')
    expect(fileNameOf(null)).toBeUndefined()
  })
})
