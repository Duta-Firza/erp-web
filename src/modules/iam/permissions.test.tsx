import { screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { companyNavItems, groupNavItems } from '@/app/navigation'
import { ids, meFixtures } from '@/test/fixtures'
import { setViewportWidth } from '@/test/media'
import { signedInAs } from '@/test/msw/handlers'
import { server } from '@/test/msw/server'
import { renderRoute } from '@/test/render'
import { can, hasGroupArea } from './permissions'

describe('can', () => {
  it('reads group permissions without a company', () => {
    expect(can(meFixtures.superAdmin, 'org.company.create')).toBe(true)
    expect(can(meFixtures.companyAdmin, 'org.company.create')).toBe(false)
  })

  it('reads the effective permissions of the given company only', () => {
    expect(can(meFixtures.companyAdmin, 'iam.role_assignment.manage', ids.df18)).toBe(true)
    // HR Admin in DF: a role in another company does not count.
    expect(can(meFixtures.companyAdmin, 'iam.role_assignment.manage', ids.df)).toBe(false)
    expect(can(meFixtures.companyAdmin, 'iam.role.read', ids.df)).toBe(true)
    expect(can(meFixtures.companyAdmin, 'iam.role.read', ids.dft)).toBe(false)
  })

  it('denies everything without a user', () => {
    expect(can(undefined, 'org.company.read')).toBe(false)
  })

  it('opens the group area only for users with a group permission', () => {
    expect(hasGroupArea(meFixtures.superAdmin)).toBe(true)
    expect(hasGroupArea(meFixtures.companyAdmin)).toBe(false)
    expect(hasGroupArea(meFixtures.employee)).toBe(false)
  })
})

describe('role-aware navigation', () => {
  const idsOf = (items: { id: string }[]) => items.map((item) => item.id)

  it('gives the super admin every app item and the group area', () => {
    expect(
      idsOf(companyNavItems(meFixtures.superAdmin, meFixtures.superAdmin.companies[0])),
    ).toEqual([
      'home',
      'attendance',
      'requests',
      'approvals',
      'directory',
      'people',
      'companyProfile',
      'companySettings',
      'workLocations',
      'departments',
      'positions',
      'companyAccess',
      'companyAudit',
      'groupArea',
      'more',
    ])
    expect(idsOf(groupNavItems(meFixtures.superAdmin))).toEqual([
      'groupCompanies',
      'groupAdmins',
      'groupUsers',
      'groupAudit',
      'groupSettings',
      'backToApp',
    ])
  })

  it('gives a user without any company only the way home', () => {
    expect(idsOf(companyNavItems(meFixtures.employee, undefined))).toEqual(['home'])
  })

  it('hides Approvals and the company settings from a member without roles', () => {
    const member = meFixtures.member
    // The directory and "Tim saya" (PPL-03) are in the sidebar; on phones, in More.
    expect(idsOf(companyNavItems(member, member.companies[0]))).toEqual([
      'home',
      'attendance',
      'requests',
      'directory',
      'team',
      'more',
    ])
  })

  it('keeps Approvals and My company for a company admin, without the group area', () => {
    expect(
      idsOf(companyNavItems(meFixtures.companyAdmin, meFixtures.companyAdmin.companies[1])),
    ).toEqual([
      'home',
      'attendance',
      'requests',
      'approvals',
      'directory',
      'people',
      'companyProfile',
      'companySettings',
      'workLocations',
      'departments',
      'positions',
      'companyAccess',
      'companyAudit',
      'more',
    ])
  })

  it('shows four tabs to a member without roles', async () => {
    const member = meFixtures.member
    server.use(signedInAs(member))
    renderRoute('/df18')
    await screen.findByRole('heading', { level: 1, name: 'Beranda' })

    const tabs = screen
      .getAllByRole('navigation', { name: 'Navigasi utama' })
      .find((nav) => nav.closest('aside') === null) as HTMLElement
    expect(
      within(tabs)
        .getAllByRole('link')
        .map((link) => link.textContent),
    ).toEqual(['Beranda', 'Absensi', 'Pengajuan', 'Lainnya'])
  })

  it('links the group area from the desktop sidebar and the More page of a group admin', async () => {
    setViewportWidth(1280)
    renderRoute('/df/more')
    await screen.findByRole('heading', { level: 1, name: 'Lainnya' })

    const sidebar = document.querySelector('aside') as HTMLElement
    expect(within(sidebar).getByRole('link', { name: 'Kelola grup' })).toHaveAttribute(
      'href',
      '/group',
    )
    expect(
      within(screen.getByRole('main')).getByRole('link', { name: /Kelola grup/ }),
    ).toHaveAttribute('href', '/group')
  })

  it('does not offer the group area to a company admin', async () => {
    setViewportWidth(1280)
    server.use(signedInAs(meFixtures.companyAdmin))
    renderRoute('/df/more')
    await screen.findByRole('heading', { level: 1, name: 'Lainnya' })

    expect(screen.queryByRole('link', { name: /Kelola grup/ })).toBeNull()
  })
})
