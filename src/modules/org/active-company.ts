import type { Query, QueryClient } from '@tanstack/react-query'
import { setCompanyIdProvider } from '@/api/client'
import type { MeCompany, MeResponse } from '@/api/generated/model'
import { readStorage, storageKeys, writeStorage } from '@/lib/storage'

/*
 * The active company (ORG-03). The `$company` route activates the company of its URL: every API
 * call then carries its ID as `X-Company-Id`, and it becomes the "last used" company for `/`.
 * Tenant-scoped responses are cached under keys that do not name the company, so they are dropped
 * whenever the active company changes.
 */

const COMPANY_CODE = /^[A-Z][A-Z0-9]{1,9}$/

let activeCompanyId: string | undefined
/** The company the cached tenant-scoped responses belong to. */
let cachedCompanyId: string | undefined

/** Whether a URL segment can be a company code (codes are case-insensitive in URLs). */
export function isCompanyCode(segment: string): boolean {
  return COMPANY_CODE.test(segment.toUpperCase())
}

/** The company with this code among the ones the user can open, case-insensitively. */
export function findCompany(me: MeResponse | undefined, code: string): MeCompany | undefined {
  const wanted = code.toUpperCase()
  return me?.companies.find((company) => company.code === wanted)
}

/**
 * The signed-in user's endpoints that answer for the active company (`X-Company-Id`): my
 * employment (PPL-01), my team (PPL-03), my attendance (ATT-04 to ATT-08) and my leave (LEV).
 */
const TENANT_ME = /^\/api\/v1\/me\/(employment|team|attendance|leave)(\/|$)/

/**
 * Responses of tenant-scoped endpoints: everything under `/api/v1/` except the group area, the
 * signed-in user, branding and auth, which do not depend on `X-Company-Id`. Some `/me` endpoints
 * are per company (see TENANT_ME).
 */
export function isTenantScopedQuery(query: Query): boolean {
  const [first] = query.queryKey
  if (typeof first !== 'string' || !first.startsWith('/api/v1/')) return false
  if (TENANT_ME.test(first)) return true
  return !/^\/api\/v1\/(group|me|branding|auth)(\/|$)/.test(first)
}

export function activateCompany(company: MeCompany, queryClient: QueryClient): void {
  const switched = cachedCompanyId !== undefined && cachedCompanyId !== company.id
  // The new ID first: the reset below refetches the queries in use, for the new company.
  activeCompanyId = company.id
  cachedCompanyId = company.id
  setCompanyIdProvider(() => activeCompanyId)
  writeStorage(storageKeys.lastCompany, company.code.toLowerCase())
  if (switched) {
    void queryClient.cancelQueries({ predicate: isTenantScopedQuery })
    // Reset, not remove: observers that stay mounted are told, and refetch.
    void queryClient.resetQueries({ predicate: isTenantScopedQuery })
  }
}

/** Leaves the company context (the group area, the company picker). */
export function deactivateCompany(): void {
  activeCompanyId = undefined
  setCompanyIdProvider(undefined)
}

/** For tests: forget the active company and the cache owner. */
export function resetActiveCompany(): void {
  activeCompanyId = undefined
  cachedCompanyId = undefined
  setCompanyIdProvider(undefined)
}

/** The code (lower case) of the company last opened on this device, if any. */
export function lastCompanyCode(): string | undefined {
  return readStorage(storageKeys.lastCompany) ?? undefined
}

export type HomeTarget =
  | { kind: 'company'; code: string }
  | { kind: 'picker' }
  | { kind: 'group' }
  | { kind: 'empty' }

/**
 * Where `/` leads (ORG-03, PPL-02): the company last used on this device if the user can still open
 * it, then the user's default company, then the only company, the picker when there are several,
 * the group area for a super admin without companies, otherwise the "no company yet" state.
 */
export function resolveHome(
  me: MeResponse,
  lastCode: string | undefined,
  hasGroupArea: boolean,
): HomeTarget {
  const openable = me.companies
  const last = lastCode ? findCompany(me, lastCode) : undefined
  if (last) return { kind: 'company', code: last.code.toLowerCase() }
  // The API clears a default the user can no longer open, but the check costs nothing.
  const preferred = openable.find((company) => company.id === me.defaultCompanyId)
  if (preferred) return { kind: 'company', code: preferred.code.toLowerCase() }
  const [only] = openable
  if (openable.length === 1 && only) return { kind: 'company', code: only.code.toLowerCase() }
  if (openable.length > 1) return { kind: 'picker' }
  if (hasGroupArea) return { kind: 'group' }
  return { kind: 'empty' }
}
