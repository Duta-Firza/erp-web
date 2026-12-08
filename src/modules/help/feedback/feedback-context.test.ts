import { describe, expect, it } from 'vitest'
import {
  buildFeedbackContext,
  type FeedbackEnvironment,
  MESSAGE_MAX,
  messageProblem,
} from './feedback-context'

const environment: FeedbackEnvironment = {
  pathname: '/df/attendance',
  companyId: '01938000-0000-7000-8000-0000000000d1',
  viewport: { width: 412.4, height: 915 },
  standalone: false,
  language: 'id',
  timezone: 'Asia/Makassar',
  online: true,
  appVersion: '0.0.0',
  appRelease: 'erp-web@ebe477299191',
}

describe('buildFeedbackContext', () => {
  it('captures the path, app, viewport, display mode, language, timezone and connection', () => {
    expect(buildFeedbackContext(environment)).toEqual({
      route: '/df/attendance',
      appVersion: '0.0.0',
      appRelease: 'erp-web@ebe477299191',
      companyId: '01938000-0000-7000-8000-0000000000d1',
      viewport: { width: 412, height: 915 },
      displayMode: 'browser',
      language: 'id',
      timezone: 'Asia/Makassar',
      online: true,
    })
  })

  it('never sends a query string or a fragment', () => {
    const context = buildFeedbackContext({
      ...environment,
      pathname: '/reset-password?token=secret#x',
    })
    expect(context.route).toBe('/reset-password')
  })

  it('leaves the company out when the user cannot open it', () => {
    expect(buildFeedbackContext({ ...environment, companyId: undefined })).not.toHaveProperty(
      'companyId',
    )
  })

  it('adds the request and error event IDs from an error state, installed and offline', () => {
    const context = buildFeedbackContext({
      ...environment,
      standalone: true,
      online: false,
      requestId: 'req-1',
      errorEventId: 'evt-1',
    })
    expect(context).toMatchObject({
      displayMode: 'standalone',
      online: false,
      requestId: 'req-1',
      errorEventId: 'evt-1',
    })
  })
})

describe('messageProblem', () => {
  it('needs 10 to 2,000 characters after trimming', () => {
    expect(messageProblem('   pendek   ')).toBe('tooShort')
    expect(messageProblem('a'.repeat(10))).toBeUndefined()
    expect(messageProblem('a'.repeat(MESSAGE_MAX))).toBeUndefined()
    expect(messageProblem('a'.repeat(MESSAGE_MAX + 1))).toBe('tooLong')
  })
})
