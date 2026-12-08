import { afterEach, describe, expect, it, vi } from 'vitest'
import { ApiProblem, clientProblemCodes } from '@/api/problem'
import { problem } from '@/test/fixtures'
import {
  classifyError,
  lastErrorEventId,
  reportError,
  resetMonitoringForTests,
  setMonitoringUser,
  startMonitoring,
} from './monitoring'
import type { SentryClient, SentrySetup } from './monitoring-sentry'

afterEach(() => resetMonitoringForTests())

function fakeSdk() {
  const captured: { error: unknown; level: string; tags: Record<string, string> }[] = []
  const users: (string | null)[] = []
  let setup: SentrySetup | undefined
  const client: SentryClient = {
    capture: (error, context) => {
      captured.push({ error, ...context })
      return `event-${captured.length}`
    },
    setUserId: (id) => users.push(id),
  }
  const loadSdk = vi.fn(async () => ({
    startSentry: (value: SentrySetup) => {
      setup = value
      return client
    },
  }))
  return { captured, users, loadSdk, setup: () => setup }
}

const withDsn = () =>
  Promise.resolve({
    environment: 'staging',
    sentry: { dsn: 'https://public@o0.ingest.de.sentry.io/1', tracesSampleRate: 0 },
  })

describe('classifyError', () => {
  it('skips API problems below 500 and the 5xx the API reported itself', () => {
    expect(classifyError(new ApiProblem(problem(422, 'VALIDATION_FAILED')))).toBeNull()
    expect(classifyError(new ApiProblem(problem(500, 'INTERNAL_ERROR')))).toBeNull()
  })

  it('reports a 5xx the API did not produce (a proxy error page)', () => {
    const proxy = new ApiProblem(problem(502, clientProblemCodes.unexpectedResponse))
    expect(classifyError(proxy)).toBe('error')
  })

  it('skips offline failures and aborted requests', () => {
    expect(classifyError(new ApiProblem(problem(0, clientProblemCodes.network)))).toBeNull()
    expect(classifyError(new DOMException('aborted', 'AbortError'))).toBeNull()
    expect(classifyError(new TypeError('Failed to fetch'), false)).toBeNull()
  })

  it('reports a missing chunk as a warning and other errors as errors', () => {
    const chunk = new TypeError('Failed to fetch dynamically imported module: /assets/x.js')
    expect(classifyError(chunk, true)).toBe('warning')
    expect(classifyError(new Error('boom'), true)).toBe('error')
  })
})

describe('reportError', () => {
  it('buffers before the SDK loads, then sends with the user, at most 20', async () => {
    const sdk = fakeSdk()
    setMonitoringUser('u-1')
    for (let index = 0; index < 25; index += 1) reportError(new Error(`early ${index}`))
    reportError(new Error('chunk'), { level: 'warning', tags: { source: 'window' } })

    await startMonitoring({ loadConfig: withDsn, loadSdk: sdk.loadSdk, release: 'erp-web@abc' })

    expect(sdk.loadSdk).toHaveBeenCalledOnce()
    expect(sdk.setup()).toMatchObject({ environment: 'staging', release: 'erp-web@abc' })
    expect(sdk.users).toEqual(['u-1'])
    expect(sdk.captured).toHaveLength(20)
    reportError(new Error('late'), { tags: { source: 'route' } })
    expect(sdk.captured.at(-1)).toMatchObject({ level: 'error', tags: { source: 'route' } })
    expect(lastErrorEventId()).toBe('event-21')
  })

  it('reports the same error once', async () => {
    const sdk = fakeSdk()
    await startMonitoring({ loadConfig: withDsn, loadSdk: sdk.loadSdk })
    const error = new Error('render')
    reportError(error, { tags: { source: 'react' } })
    reportError(error, { tags: { source: 'route' } })
    expect(sdk.captured).toHaveLength(1)
  })

  it('loads nothing and drops the buffer without a DSN', async () => {
    const sdk = fakeSdk()
    reportError(new Error('early'))
    await startMonitoring({
      loadConfig: () => Promise.resolve({ environment: 'development', sentry: null }),
      loadSdk: sdk.loadSdk,
    })
    reportError(new Error('late'))
    expect(sdk.loadSdk).not.toHaveBeenCalled()
    expect(sdk.captured).toEqual([])
  })

  it('drops expected problems in beforeSend, and scrubs the rest', async () => {
    const sdk = fakeSdk()
    await startMonitoring({ loadConfig: withDsn, loadSdk: sdk.loadSdk })
    const beforeSend = sdk.setup()?.beforeSend
    if (!beforeSend) throw new Error('not started')
    const notFound = new ApiProblem(problem(404, 'NOT_FOUND'))
    expect(beforeSend({ type: undefined }, { originalException: notFound })).toBeNull()
    const sent = beforeSend(
      { type: undefined, message: 'for dewi@example.test' },
      { originalException: new Error('x') },
    )
    expect(sent?.message).toBe('for [email]')
  })
})
