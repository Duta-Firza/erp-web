import { useQueryClient } from '@tanstack/react-query'
import { useCallback } from 'react'
import { getGetMeQueryKey } from '@/api/generated/endpoints/me/me'
import type { MeResponse, MeUser } from '@/api/generated/model'
import { isTenantScopedQuery } from '@/modules/org/active-company'

/**
 * After `PATCH /me` (PPL-05): the saved user replaces the one in `/me`, so the shell shows the new
 * name and photo at once, and the company data that shows people (employee records, the
 * directory) is refetched the next time it is used, in every company.
 */
export function useApplySavedUser() {
  const queryClient = useQueryClient()
  return useCallback(
    (user: MeUser) => {
      queryClient.setQueryData<MeResponse>(getGetMeQueryKey(), (me) => me && { ...me, user })
      void queryClient.invalidateQueries({ predicate: isTenantScopedQuery })
    },
    [queryClient],
  )
}
