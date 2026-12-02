import { useQuery } from '@tanstack/react-query'
import { useCallback, useEffect, useState } from 'react'
import { z } from 'zod'
import {
  getLookupEmployeeEmailUrl,
  lookupEmployeeEmail,
} from '@/api/generated/endpoints/employees/employees'
import type { EmployeeEmailLookup } from '@/api/generated/model'

/** How long the email must stay unchanged before it is looked up. */
const LOOKUP_DELAY_MS = 500

const emailShape = z.email()

/**
 * The key prefix of every lookup, to invalidate them after an employee is created. It starts with
 * the URL like the generated keys, so switching company resets it (tenant-scoped).
 */
export const emailLookupKey = [getLookupEmployeeEmailUrl()] as const

function normalize(email: string): string {
  return email.trim().toLowerCase()
}

/**
 * Looks up an email before an employee is created (PPL-01): no account (`new`), an account that
 * will be linked (`existing_account`, with its name), or an active employment here already
 * (`already_active`). It runs once the email stopped changing for a moment, or at once when the
 * field loses focus (`flush`). A newer email cancels the request for an older one, and `result` is
 * only given for the email as it is now, never for one typed earlier.
 */
export function useEmailLookup(email: string, { enabled }: { enabled: boolean }) {
  const current = normalize(email)
  const [target, setTarget] = useState('')

  useEffect(() => {
    const timer = window.setTimeout(() => setTarget(current), LOOKUP_DELAY_MS)
    return () => window.clearTimeout(timer)
  }, [current])
  const flush = useCallback(() => setTarget(current), [current])

  const valid = emailShape.safeParse(target).success
  const query = useQuery({
    // The email is part of the key, so a newer one makes the older request unused, and React
    // Query aborts it (the signal is passed on).
    queryKey: [...emailLookupKey, target],
    queryFn: ({ signal }) => lookupEmployeeEmail({ email: target }, { signal }),
    enabled: enabled && valid,
    staleTime: 30_000,
    retry: false,
  })

  const settled = enabled && valid && target === current
  const result: EmployeeEmailLookup | undefined = settled ? query.data : undefined
  return {
    result,
    /** The lookup for the current email is in flight. */
    checking: settled && query.isFetching,
    flush,
  }
}
