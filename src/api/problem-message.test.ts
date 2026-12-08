import { describe, expect, it } from 'vitest'
import { i18n } from '@/i18n'
import type { Problem } from './generated/model'
import { ApiProblem } from './problem'
import { problemMessage } from './problem-message'

const problemWith = (code: string, status = 400): ApiProblem => {
  const problem: Problem = {
    type: 'about:blank',
    title: 'Error',
    status,
    code,
    detail: 'English detail from the server',
    instance: '/api/x',
    requestId: 'r',
  }
  return new ApiProblem(problem)
}

describe('problemMessage', () => {
  it('maps a known code to its translation, in the current language', async () => {
    const t = i18n.t.bind(i18n)
    expect(problemMessage(t, problemWith('FORBIDDEN', 403))).toBe(
      'Kamu belum punya akses untuk tindakan ini.',
    )
    await i18n.changeLanguage('en')
    expect(problemMessage(t, problemWith('FORBIDDEN', 403))).toBe(
      "You don't have access to this action.",
    )
  })

  it('falls back to a generic message for unknown codes and non-API errors', () => {
    const t = i18n.t.bind(i18n)
    expect(problemMessage(t, problemWith('SOMETHING_NEW'))).toBe(
      'Ups, ada kendala. Coba sekali lagi, ya.',
    )
    expect(problemMessage(t, problemWith('default'))).toBe(
      'Ups, ada kendala. Coba sekali lagi, ya.',
    )
    expect(problemMessage(t, new Error('boom'))).toBe('Ups, ada kendala. Coba sekali lagi, ya.')
  })
})
