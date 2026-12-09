import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import type { MeResponse } from '@/api/generated/model'
import { hrAdminPermissions, ids, meFixtures } from '@/test/fixtures'
import { setViewportWidth } from '@/test/media'
import { fakeRoleAssignmentsApi } from '@/test/msw/fake-role-assignments'
import { signedInAs } from '@/test/msw/handlers'
import { server } from '@/test/msw/server'
import { renderRoute } from '@/test/render'

/** HR Admin of DF18: may view the roles, not change them. */
const hrAdmin: MeResponse = {
  ...meFixtures.member,
  companies: [
    {
      id: ids.df18,
      code: 'DF18',
      displayName: 'Duta Firza 18',
      brandColor: '#16a34a',
      logoUrl: null,
      status: 'active',
      roles: ['hr_admin'],
      permissions: hrAdminPermissions,
      canApprove: true,
    },
  ],
}

describe('company access', () => {
  it('lists the people with roles in the active company', async () => {
    const api = fakeRoleAssignmentsApi()
    server.use(signedInAs(meFixtures.companyAdmin))
    renderRoute('/df18/settings/access')

    const list = await screen.findByRole('list', { name: 'Orang dengan peran' })
    expect(
      within(list)
        .getAllByRole('button')
        .map((row) => row.textContent),
    ).toEqual([
      expect.stringContaining('Siti Rahma (Kamu)Admin Perusahaan'),
      expect.stringContaining('Budi SantosoAdmin HR'),
    ])
    expect(api.companyIds).toContain(ids.df18)
  })

  it('grants a role from the person sheet', async () => {
    const api = fakeRoleAssignmentsApi()
    server.use(signedInAs(meFixtures.companyAdmin))
    const user = userEvent.setup()
    renderRoute('/df18/settings/access')

    await user.click(await screen.findByRole('button', { name: /Budi Santoso/ }))
    const sheet = await screen.findByRole('dialog', { name: 'Peran Budi Santoso' })
    await user.click(
      await within(sheet).findByRole('button', { name: 'Tambahkan peran Admin Perusahaan' }),
    )

    expect(await screen.findByText('Budi Santoso sekarang Admin Perusahaan.')).toBeVisible()
    expect(api.creates).toEqual([{ userId: ids.employee, roleCode: 'company_admin' }])
    expect(
      await within(sheet).findByRole('button', { name: 'Cabut peran Admin Perusahaan' }),
    ).toBeVisible()
  })

  it('explains LAST_COMPANY_ADMIN when the last Company Admin is removed', async () => {
    fakeRoleAssignmentsApi()
    server.use(signedInAs(meFixtures.companyAdmin))
    const user = userEvent.setup()
    renderRoute('/df18/settings/access')

    // In the page: the signed-in Siti's own name is also on the user menu in the header.
    const main = await screen.findByRole('main')
    await user.click(await within(main).findByRole('button', { name: /Siti Rahma/ }))
    const sheet = await screen.findByRole('dialog', { name: 'Peran Siti Rahma' })
    await user.click(
      await within(sheet).findByRole('button', { name: 'Cabut peran Admin Perusahaan' }),
    )
    const confirm = await screen.findByRole('alertdialog', {
      name: 'Cabut peran Admin Perusahaan?',
    })
    expect(confirm).toHaveTextContent('Kamu tidak akan lagi memegang peran Admin Perusahaan')
    await user.click(within(confirm).getByRole('button', { name: 'Cabut' }))

    expect(
      await screen.findByText(
        'Admin Perusahaan terakhir tidak bisa dicabut. Tambahkan admin lain lebih dulu.',
      ),
    ).toBeVisible()
  })

  it('removes a role after confirmation', async () => {
    const api = fakeRoleAssignmentsApi()
    server.use(signedInAs(meFixtures.companyAdmin))
    const user = userEvent.setup()
    renderRoute('/df18/settings/access')

    await user.click(await screen.findByRole('button', { name: /Budi Santoso/ }))
    const sheet = await screen.findByRole('dialog', { name: 'Peran Budi Santoso' })
    await user.click(await within(sheet).findByRole('button', { name: 'Cabut peran Admin HR' }))
    await user.click(
      within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Cabut' }),
    )

    expect(await screen.findByText('Peran Admin HR dicabut dari Budi Santoso.')).toBeVisible()
    expect(api.deletes).toEqual(['ra-2'])
  })

  it('explains USER_NOT_MEMBER when a super admin picks a non-member', async () => {
    const api = fakeRoleAssignmentsApi()
    const user = userEvent.setup()
    renderRoute('/df18/settings/access')
    await screen.findByRole('list', { name: 'Orang dengan peran' })

    await user.click(screen.getByRole('button', { name: 'Tambah peran' }))
    const search = await screen.findByRole('dialog', { name: 'Pilih orang' })
    await user.click(await within(search).findByRole('button', { name: /Admin Grup/ }))
    const sheet = await screen.findByRole('dialog', { name: 'Peran Admin Grup' })
    await user.click(await within(sheet).findByRole('button', { name: 'Tambahkan peran Admin HR' }))

    expect(await screen.findByText('Pengguna ini bukan anggota perusahaan.')).toBeVisible()
    expect(api.creates).toEqual([{ userId: ids.superAdmin, roleCode: 'hr_admin' }])
  })

  it('lets a Company Admin pick among the members only', async () => {
    fakeRoleAssignmentsApi()
    server.use(signedInAs(meFixtures.companyAdmin))
    const user = userEvent.setup()
    renderRoute('/df18/settings/access')
    await screen.findByRole('list', { name: 'Orang dengan peran' })

    await user.click(screen.getByRole('button', { name: 'Tambah peran' }))
    const picker = await screen.findByRole('dialog', { name: 'Pilih orang' })
    const members = await within(picker).findByRole('list', { name: 'Anggota' })
    expect(within(members).getAllByRole('button')).toHaveLength(2)
    expect(within(picker).queryByLabelText('Cari pengguna')).toBeNull()
  })

  it('shows a table with a role filter on desktop', async () => {
    setViewportWidth(1280)
    fakeRoleAssignmentsApi()
    server.use(signedInAs(meFixtures.companyAdmin))
    const user = userEvent.setup()
    const { router } = renderRoute('/df18/settings/access')

    const table = await screen.findByRole('table')
    expect(
      within(table)
        .getAllByRole('columnheader')
        .map((cell) => cell.textContent),
    ).toEqual(['Nama', 'Email', 'Peran', 'Sejak', 'Tindakan'])
    await user.selectOptions(screen.getByLabelText('Peran'), 'hr_admin')
    await waitFor(() => expect(router.state.location.search).toEqual({ role: 'hr_admin' }))
    await waitFor(() =>
      expect(within(screen.getByRole('table')).getAllByRole('row')).toHaveLength(2),
    )
  })

  it('is read-only for an HR Admin', async () => {
    fakeRoleAssignmentsApi()
    server.use(signedInAs(hrAdmin))
    renderRoute('/df18/settings/access')

    const list = await screen.findByRole('list', { name: 'Orang dengan peran' })
    expect(
      screen.getByText('Kamu bisa melihat siapa memegang peran, tapi belum bisa mengubahnya.'),
    ).toBeVisible()
    expect(screen.queryByRole('button', { name: 'Tambah peran' })).toBeNull()
    expect(within(list).queryAllByRole('button')).toEqual([])
  })

  it('shows the no-access state to a member without the permission', async () => {
    server.use(signedInAs(meFixtures.member))
    renderRoute('/df18/settings/access')

    expect(await screen.findByText('Tidak ada akses')).toBeVisible()
  })
})
