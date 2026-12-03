import type { Query } from '@tanstack/react-query'
import { describe, expect, it } from 'vitest'
import type { MeResponse } from '@/api/generated/model'
import { ids, meFixtures } from '@/test/fixtures'
import { findCompany, isCompanyCode, isTenantScopedQuery, resolveHome } from './active-company'

const oneCompany: MeResponse = {
  ...meFixtures.companyAdmin,
  companies: meFixtures.companyAdmin.companies.slice(1),
}

describe('company codes', () => {
  it('accepts codes in any letter case and rejects other segments', () => {
    expect(isCompanyCode('df18')).toBe(true)
    expect(isCompanyCode('DF18')).toBe(true)
    expect(isCompanyCode('d')).toBe(false)
    expect(isCompanyCode('1df')).toBe(false)
    expect(isCompanyCode('this-page-does-not-exist')).toBe(false)
  })

  it('finds a company case-insensitively', () => {
    expect(findCompany(meFixtures.companyAdmin, 'Df18')?.code).toBe('DF18')
    expect(findCompany(meFixtures.companyAdmin, 'dft')).toBeUndefined()
  })
})

describe('resolveHome', () => {
  it('prefers the last company used on this device, if it can still be opened', () => {
    expect(resolveHome(meFixtures.companyAdmin, 'df18', false)).toEqual({
      kind: 'company',
      code: 'df18',
    })
    expect(resolveHome(meFixtures.companyAdmin, 'dft', false)).toEqual({ kind: 'picker' })
  })

  it('then opens the default company (PPL-02)', () => {
    const withDefault = { ...meFixtures.companyAdmin, defaultCompanyId: ids.df18 }
    expect(resolveHome(withDefault, undefined, false)).toEqual({ kind: 'company', code: 'df18' })
    // The last company used on this device still wins.
    expect(resolveHome(withDefault, 'df', false)).toEqual({ kind: 'company', code: 'df' })
    // A last company that can no longer be opened falls through to the default.
    expect(resolveHome(withDefault, 'dft', false)).toEqual({ kind: 'company', code: 'df18' })
    // A default the user cannot open is ignored.
    const lost = { ...meFixtures.companyAdmin, defaultCompanyId: ids.dft }
    expect(resolveHome(lost, undefined, false)).toEqual({ kind: 'picker' })
  })

  it('opens the only company', () => {
    expect(resolveHome(oneCompany, undefined, false)).toEqual({ kind: 'company', code: 'df18' })
  })

  it('shows the picker when there are several companies', () => {
    expect(resolveHome(meFixtures.superAdmin, undefined, true)).toEqual({ kind: 'picker' })
  })

  it('opens the group area for a super admin without companies, else the empty state', () => {
    const noCompanies = { ...meFixtures.superAdmin, companies: [] }
    expect(resolveHome(noCompanies, undefined, true)).toEqual({ kind: 'group' })
    expect(resolveHome(meFixtures.employee, undefined, false)).toEqual({ kind: 'empty' })
  })
})

describe('isTenantScopedQuery', () => {
  const query = (key: string) => ({ queryKey: [key] }) as unknown as Query

  it('covers the company data and the per-company /me endpoints, not the user or the group', () => {
    expect(isTenantScopedQuery(query('/api/v1/employees'))).toBe(true)
    expect(isTenantScopedQuery(query('/api/v1/directory'))).toBe(true)
    expect(isTenantScopedQuery(query('/api/v1/me/team'))).toBe(true)
    expect(isTenantScopedQuery(query('/api/v1/me/employment'))).toBe(true)
    expect(isTenantScopedQuery(query('/api/v1/me/attendance/today'))).toBe(true)
    expect(isTenantScopedQuery(query('/api/v1/me/leave/ledger'))).toBe(true)
    expect(isTenantScopedQuery(query('/api/v1/me/approvals/summary'))).toBe(false)
    expect(isTenantScopedQuery(query('/api/v1/me/notification-preferences'))).toBe(false)
    expect(isTenantScopedQuery(query('/api/v1/me'))).toBe(false)
    expect(isTenantScopedQuery(query('/api/v1/me/companies'))).toBe(false)
    expect(isTenantScopedQuery(query('/api/v1/me/sessions'))).toBe(false)
    expect(isTenantScopedQuery(query('/api/v1/group/users'))).toBe(false)
    expect(isTenantScopedQuery(query('/api/v1/branding'))).toBe(false)
  })
})
