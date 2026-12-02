import { QueryClientProvider } from '@tanstack/react-query'
import { act, renderHook, waitFor } from '@testing-library/react'
import { delay, HttpResponse, http } from 'msw'
import type { ReactNode } from 'react'
import { describe, expect, it } from 'vitest'
import type { EmployeeEmailLookup, EmployeeEmailLookupRequest } from '@/api/generated/model'
import { server } from '@/test/msw/server'
import { createTestQueryClient } from '@/test/render'
import { useEmailLookup } from './use-email-lookup'

function wrapper({ children }: { children: ReactNode }) {
  return <QueryClientProvider client={createTestQueryClient()}>{children}</QueryClientProvider>
}

describe('useEmailLookup', () => {
  it('answers for the current email only and cancels the request for an older one', async () => {
    const aborted: string[] = []
    const asked: string[] = []
    server.use(
      http.post('/api/v1/employees/email-lookup', async ({ request }) => {
        const { email } = (await request.json()) as EmployeeEmailLookupRequest
        asked.push(email)
        request.signal.addEventListener('abort', () => aborted.push(email))
        if (email === 'lambat@example.test') await delay(2_000)
        return HttpResponse.json<EmployeeEmailLookup>(
          email === 'rina@example.test'
            ? { status: 'existing_account', fullName: 'Rina Wulandari' }
            : { status: 'new' },
        )
      }),
    )
    const { result, rerender } = renderHook(
      ({ email }: { email: string }) => useEmailLookup(email, { enabled: true }),
      { wrapper, initialProps: { email: ' Lambat@Example.test ' } },
    )
    // Leaving the field looks it up at once (normalised).
    act(() => result.current.flush())
    await waitFor(() => expect(asked).toEqual(['lambat@example.test']))
    expect(result.current.checking).toBe(true)

    // A newer email: nothing is shown for it until its own answer, and the old request is dropped.
    rerender({ email: 'rina@example.test' })
    expect(result.current.result).toBeUndefined()
    act(() => result.current.flush())
    await waitFor(() =>
      expect(result.current.result).toEqual({
        status: 'existing_account',
        fullName: 'Rina Wulandari',
      }),
    )
    expect(aborted).toEqual(['lambat@example.test'])
  })

  it('waits until the email stops changing, and skips invalid ones', async () => {
    const asked: string[] = []
    server.use(
      http.post('/api/v1/employees/email-lookup', async ({ request }) => {
        asked.push(((await request.json()) as EmployeeEmailLookupRequest).email)
        return HttpResponse.json<EmployeeEmailLookup>({ status: 'new' })
      }),
    )
    const { result, rerender } = renderHook(
      ({ email }: { email: string }) => useEmailLookup(email, { enabled: true }),
      { wrapper, initialProps: { email: 'rina@' } },
    )
    rerender({ email: 'rina@exam' })
    rerender({ email: 'rina@example.test' })
    await waitFor(() => expect(result.current.result).toEqual({ status: 'new' }))
    expect(asked).toEqual(['rina@example.test'])
  })

  it('does nothing when disabled (editing an employee)', async () => {
    let calls = 0
    server.use(
      http.post('/api/v1/employees/email-lookup', () => {
        calls += 1
        return HttpResponse.json<EmployeeEmailLookup>({ status: 'new' })
      }),
    )
    const { result } = renderHook(() => useEmailLookup('rina@example.test', { enabled: false }), {
      wrapper,
    })
    act(() => result.current.flush())
    await new Promise((resolve) => setTimeout(resolve, 600))
    expect(calls).toBe(0)
    expect(result.current.result).toBeUndefined()
  })
})
