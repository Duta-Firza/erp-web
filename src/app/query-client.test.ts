import { HttpResponse, http } from 'msw'
import { describe, expect, it } from 'vitest'
import { ApiProblem } from '@/api/problem'
import { onSessionExpired } from '@/modules/iam/session-events'
import { problem } from '@/test/fixtures'
import { server } from '@/test/msw/server'
import { createQueryClient, shouldRetryQuery } from './query-client'

class HttpError extends Error {
  readonly status: number

  constructor(status: number) {
    super(`HTTP ${status}`)
    this.status = status
  }
}

async function getJson(url: string): Promise<unknown> {
  const response = await fetch(url)
  if (!response.ok) throw new HttpError(response.status)
  return response.json()
}

describe('shouldRetryQuery', () => {
  it.each([400, 401, 403, 404, 409, 422])('never retries a %i', (status) => {
    expect(shouldRetryQuery(0, new HttpError(status))).toBe(false)
  })

  it.each([408, 429, 500, 503])('retries a %i up to twice', (status) => {
    expect(shouldRetryQuery(0, new HttpError(status))).toBe(true)
    expect(shouldRetryQuery(1, new HttpError(status))).toBe(true)
    expect(shouldRetryQuery(2, new HttpError(status))).toBe(false)
  })

  it('retries network errors without a status', () => {
    expect(shouldRetryQuery(0, new TypeError('Failed to fetch'))).toBe(true)
  })
})

describe('createQueryClient', () => {
  const url = new URL('/api/example', window.location.origin).toString()

  function countRequests(status: number): () => number {
    let count = 0
    server.use(
      http.get(url, () => {
        count += 1
        return HttpResponse.json({ code: 'EXAMPLE' }, { status })
      }),
    )
    return () => count
  }

  it('does not retry a 404 from the API', async () => {
    const requests = countRequests(404)
    const queryClient = createQueryClient()

    await expect(
      queryClient.fetchQuery({ queryKey: ['example'], queryFn: () => getJson(url), retryDelay: 0 }),
    ).rejects.toMatchObject({ status: 404 })
    expect(requests()).toBe(1)
  })

  it('retries a 500 twice before failing', async () => {
    const requests = countRequests(500)
    const queryClient = createQueryClient()

    await expect(
      queryClient.fetchQuery({ queryKey: ['example'], queryFn: () => getJson(url), retryDelay: 0 }),
    ).rejects.toMatchObject({ status: 500 })
    expect(requests()).toBe(3)
  })
})

describe('session expiry signal', () => {
  const unauthenticated = new ApiProblem(problem(401, 'UNAUTHENTICATED'))

  function listen() {
    const calls = { count: 0 }
    const stop = onSessionExpired(() => {
      calls.count += 1
    })
    return { calls, stop }
  }

  it('stays quiet when /me answers 401 before it ever loaded (no session yet)', async () => {
    const { calls, stop } = listen()
    const queryClient = createQueryClient()

    await expect(
      queryClient.fetchQuery({
        queryKey: ['me'],
        queryFn: () => Promise.reject(unauthenticated),
        meta: { sessionProbe: true },
      }),
    ).rejects.toBe(unauthenticated)
    expect(calls.count).toBe(0)
    stop()
  })

  it('fires when /me answers 401 after it loaded (the session ended)', async () => {
    const { calls, stop } = listen()
    const queryClient = createQueryClient()
    queryClient.setQueryData(['me'], { signedIn: true })

    await queryClient
      .fetchQuery({
        queryKey: ['me'],
        queryFn: () => Promise.reject(unauthenticated),
        meta: { sessionProbe: true },
        staleTime: 0,
      })
      .catch(() => undefined)
    expect(calls.count).toBe(1)
    stop()
  })

  it('fires for any other query or mutation, unless the mutation opts out', async () => {
    const { calls, stop } = listen()
    const queryClient = createQueryClient()

    await queryClient
      .fetchQuery({ queryKey: ['things'], queryFn: () => Promise.reject(unauthenticated) })
      .catch(() => undefined)
    await queryClient
      .getMutationCache()
      .build(queryClient, { mutationFn: () => Promise.reject(unauthenticated) })
      .execute(undefined)
      .catch(() => undefined)
    await queryClient
      .getMutationCache()
      .build(queryClient, {
        mutationFn: () => Promise.reject(unauthenticated),
        meta: { ignoreUnauthenticated: true },
      })
      .execute(undefined)
      .catch(() => undefined)
    expect(calls.count).toBe(2)
    stop()
  })

  it('ignores other errors, including a 401 with another code', async () => {
    const { calls, stop } = listen()
    const queryClient = createQueryClient()

    await queryClient
      .fetchQuery({
        queryKey: ['login'],
        queryFn: () => Promise.reject(new ApiProblem(problem(401, 'INVALID_CREDENTIALS'))),
      })
      .catch(() => undefined)
    expect(calls.count).toBe(0)
    stop()
  })
})
