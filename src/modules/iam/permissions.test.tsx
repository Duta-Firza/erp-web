import { screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import type { MeResponse } from '@/api/generated/model'
import { adminEntryVisible, companyNavItems, groupNavItems, isCompanyAdmin } from '@/app/navigation'
import { hrAdminPermissions, ids, meFixtures } from '@/test/fixtures'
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

  it('gives the super admin every app item but "Pengajuan" (no employment) and the group area', () => {
    expect(
      idsOf(companyNavItems(meFixtures.superAdmin, meFixtures.superAdmin.companies[0])),
    ).toEqual([
      'home',
      'attendance',
      'leave',
      'approvals',
      'directory',
      'people',
      'companyProfile',
      'companySettings',
      'workLocations',
      'holidays',
      'schedules',
      'attendancePolicy',
      'approvalFlows',
      'leaveSettings',
      'departments',
      'positions',
      'companyAccess',
      'companyAudit',
      'groupArea',
      'more',
      'help',
    ])
    expect(idsOf(groupNavItems(meFixtures.superAdmin))).toEqual([
      'groupCompanies',
      'groupAdmins',
      'groupUsers',
      'groupHolidays',
      'groupAudit',
      'groupSettings',
      'groupFeedback',
      'groupSystem',
      'backToApp',
      'help',
      'groupMore',
    ])
  })

  it('gives a user without any company only the way home', () => {
    expect(idsOf(companyNavItems(meFixtures.employee, undefined))).toEqual(['home', 'help'])
  })

  it('hides Approvals and the company settings from a member without roles', () => {
    const member = meFixtures.member
    // The directory, "Tim saya" (PPL-03) and the read-only work locations (ORG-04) are in the
    // sidebar; on phones, in More.
    expect(idsOf(companyNavItems(member, member.companies[0]))).toEqual([
      'home',
      'attendance',
      'leave',
      'requests',
      'directory',
      'team',
      'workLocations',
      'more',
      'help',
    ])
  })

  it('keeps Approvals and My company for a company admin, without the group area', () => {
    expect(
      idsOf(companyNavItems(meFixtures.companyAdmin, meFixtures.companyAdmin.companies[1])),
    ).toEqual([
      'home',
      'attendance',
      'leave',
      'approvals',
      'directory',
      'people',
      'companyProfile',
      'companySettings',
      'workLocations',
      'holidays',
      'schedules',
      'attendancePolicy',
      'approvalFlows',
      'leaveSettings',
      'departments',
      'positions',
      'companyAccess',
      'companyAudit',
      'more',
      'help',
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

const [meCompany] = meFixtures.member.companies
if (!meCompany) throw new Error('The member fixture has no company')

describe('administration entries', () => {
  const idsOf = (items: { id: string; group: string }[]) =>
    items.map((item) => `${item.group}:${item.id}`)
  /** An employee as the API sends it: the implicit role with its read permissions. */
  const employee: MeResponse = {
    ...meFixtures.member,
    companies: [
      {
        ...meCompany,
        roles: ['employee'],
        permissions: [
          'org.company_settings.read',
          'org.work_location.read',
          'org.department.read',
          'people.directory.read',
        ],
      },
    ],
  }

  it('lists none for the implicit employee role; work locations go with the company information', () => {
    const [company] = employee.companies
    expect(idsOf(companyNavItems(employee, company))).toEqual([
      'main:home',
      'main:attendance',
      'main:leave',
      'main:requests',
      'main:directory',
      'main:team',
      'main:workLocations',
      'account:more',
      'account:help',
    ])
  })

  it('lists them for an admin role, with work locations among them', () => {
    const hr: MeResponse = {
      ...employee,
      companies: [
        { ...meCompany, roles: ['hr_admin', 'employee'], permissions: hrAdminPermissions },
      ],
    }
    const items = idsOf(companyNavItems(hr, hr.companies[0]))
    expect(items).toContain('main:people')
    expect(items).toContain('company:companySettings')
    expect(items).toContain('company:workLocations')
    expect(items).toContain('company:departments')
    expect(items).not.toContain('main:workLocations')
  })

  it('lists one page for a holder of its manage permission without an admin role', () => {
    const [company] = employee.companies
    if (!company) throw new Error('no company')
    const manager: MeResponse = {
      ...employee,
      companies: [
        { ...company, permissions: [...company.permissions, 'org.work_location.manage'] },
      ],
    }
    const items = idsOf(companyNavItems(manager, manager.companies[0]))
    expect(items).toContain('company:workLocations')
    expect(items).not.toContain('main:workLocations')
    expect(items).not.toContain('company:departments')
  })

  it('treats any group role as an admin', () => {
    const [company] = employee.companies
    if (!company) throw new Error('no company')
    expect(isCompanyAdmin({ ...employee, groupRoles: ['group_super_admin'] }, company)).toBe(true)
    expect(isCompanyAdmin(employee, company)).toBe(false)
    expect(adminEntryVisible(employee, company, null)).toBe(false)
  })

  it('shows only the read-only entries on the More page of an employee', async () => {
    server.use(signedInAs(employee))
    renderRoute('/df18/more')
    await screen.findByRole('heading', { level: 1, name: 'Lainnya' })
    const main = screen.getByRole('main')
    expect(within(main).getByRole('link', { name: /^Lokasi kerja/ })).toHaveAttribute(
      'href',
      '/df18/settings/locations',
    )
    expect(within(main).queryByRole('heading', { name: 'Administrasi' })).toBeNull()
    expect(within(main).queryByRole('link', { name: /^Departemen/ })).toBeNull()
    expect(within(main).queryByRole('link', { name: /^Pengaturan(?! notifikasi)/ })).toBeNull()
  })
})
