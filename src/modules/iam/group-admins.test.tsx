import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { HttpResponse, http } from 'msw'
import { describe, expect, it } from 'vitest'
import type {
  CreateGroupRoleAssignmentRequest,
  GroupRoleAssignment,
  GroupRoleAssignmentList,
  MeResponse,
  UserList,
} from '@/api/generated/model'
import { meFixtures, superAdminAssignment, userFixtures } from '@/test/fixtures'
import { setViewportWidth } from '@/test/media'
import { problemResponse, signedInAs } from '@/test/msw/handlers'
import { server } from '@/test/msw/server'
import { renderRoute } from '@/test/render'

function fakeGroupAdminsApi(initial: GroupRoleAssignment[]) {
  const state = {
    assignments: [...initial],
    creates: [] as CreateGroupRoleAssignmentRequest[],
    deletes: [] as string[],
  }
  server.use(
    http.get('/api/v1/group/role-assignments', () =>
      HttpResponse.json<GroupRoleAssignmentList>({ data: state.assignments, nextCursor: null }),
    ),
    http.post('/api/v1/group/role-assignments', async ({ request }) => {
      const body = (await request.json()) as CreateGroupRoleAssignmentRequest
      state.creates.push(body)
      const user = Object.values(userFixtures).find((candidate) => candidate.id === body.userId)
      if (!user) return problemResponse(422, 'USER_NOT_FOUND')
      const created = superAdminAssignment(user, `a-${state.assignments.length + 1}`)
      state.assignments.push(created)
      return HttpResponse.json<GroupRoleAssignment>(created, { status: 201 })
    }),
    http.delete('/api/v1/group/role-assignments/:id', ({ params }) => {
      if (state.assignments.length === 1) return problemResponse(409, 'LAST_SUPER_ADMIN')
      state.deletes.push(String(params.id))
      state.assignments = state.assignments.filter((item) => item.id !== params.id)
      return new HttpResponse(null, { status: 204 })
    }),
    http.get('/api/v1/group/users', ({ request }) => {
      const query = new URL(request.url).searchParams.get('query')?.toLowerCase() ?? ''
      const data = Object.values(userFixtures).filter(
        (user) => user.fullName.toLowerCase().includes(query) || user.email.includes(query),
      )
      return HttpResponse.json<UserList>({ data, nextCursor: null })
    }),
  )
  return state
}

const admin = superAdminAssignment(userFixtures.superAdmin, 'a-1')
const second = superAdminAssignment(userFixtures.companyAdmin, 'a-2')

describe('group admins', () => {
  it('lists the super admins with the signed-in user marked', async () => {
    fakeGroupAdminsApi([admin, second])
    renderRoute('/group/admins')

    expect(await screen.findByText('Admin Grup (Kamu)')).toBeVisible()
    expect(screen.getByText('Siti Rahma')).toBeVisible()
    expect(screen.getByText(/siti@example.test · Sejak/)).toBeVisible()
  })

  it('adds a super admin picked from the user search', async () => {
    const api = fakeGroupAdminsApi([admin])
    const user = userEvent.setup()
    renderRoute('/group/admins')
    await screen.findByText('Admin Grup (Kamu)')

    await user.click(screen.getByRole('button', { name: 'Tambah admin' }))
    const dialog = await screen.findByRole('dialog', { name: 'Tambah Super Admin Grup' })
    await user.type(within(dialog).getByLabelText('Cari pengguna'), 'budi')
    await user.click(await within(dialog).findByRole('button', { name: /Budi Santoso/ }))

    expect(await screen.findByText('Budi Santoso sekarang Super Admin Grup.')).toBeVisible()
    expect(api.creates).toEqual([
      { userId: userFixtures.employee.id, roleCode: 'group_super_admin' },
    ])
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(await screen.findByText('Budi Santoso')).toBeVisible()
  })

  it('shows current admins as not selectable in the search', async () => {
    fakeGroupAdminsApi([admin])
    const user = userEvent.setup()
    renderRoute('/group/admins')
    await screen.findByText('Admin Grup (Kamu)')

    await user.click(screen.getByRole('button', { name: 'Tambah admin' }))
    const dialog = await screen.findByRole('dialog')
    const row = (await within(dialog).findByText('admin@example.test')).closest('li') as HTMLElement

    expect(within(row).getByText('Sudah admin')).toBeVisible()
    expect(within(row).queryByRole('button')).toBeNull()
  })

  it('removes a super admin after confirmation', async () => {
    const api = fakeGroupAdminsApi([admin, second])
    const user = userEvent.setup()
    renderRoute('/group/admins')
    await screen.findByText('Siti Rahma')

    await user.click(screen.getByRole('button', { name: 'Cabut peran dari Siti Rahma' }))
    const confirm = await screen.findByRole('alertdialog', {
      name: 'Cabut peran Super Admin Grup?',
    })
    expect(confirm).toHaveTextContent('Siti Rahma tidak akan bisa lagi mengelola grup')
    await user.click(within(confirm).getByRole('button', { name: 'Cabut peran' }))

    expect(await screen.findByText('Peran Super Admin Grup dicabut dari Siti Rahma.')).toBeVisible()
    expect(api.deletes).toEqual(['a-2'])
    await waitFor(() => expect(screen.queryByText('Siti Rahma')).toBeNull())
  })

  it('does not offer to remove the last super admin', async () => {
    fakeGroupAdminsApi([admin])
    renderRoute('/group/admins')
    await screen.findByText('Admin Grup (Kamu)')

    expect(screen.queryByRole('button', { name: /Cabut peran/ })).toBeNull()
    expect(screen.getByText(/admin terakhir tidak bisa dicabut/)).toBeVisible()
  })

  it('explains LAST_SUPER_ADMIN when the API refuses a removal', async () => {
    fakeGroupAdminsApi([admin, second])
    server.use(
      http.delete('/api/v1/group/role-assignments/:id', () =>
        problemResponse(409, 'LAST_SUPER_ADMIN'),
      ),
    )
    const user = userEvent.setup()
    renderRoute('/group/admins')
    await screen.findByText('Siti Rahma')

    await user.click(screen.getByRole('button', { name: 'Cabut peran dari Siti Rahma' }))
    await user.click(
      within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Cabut peran' }),
    )

    expect(
      await screen.findByText(
        'Super Admin Grup terakhir tidak bisa dicabut. Tambahkan admin lain lebih dulu.',
      ),
    ).toBeVisible()
  })

  it('shows a table on desktop', async () => {
    setViewportWidth(1280)
    fakeGroupAdminsApi([admin, second])
    renderRoute('/group/admins')

    const table = await screen.findByRole('table')
    expect(
      within(table)
        .getAllByRole('columnheader')
        .map((cell) => cell.textContent),
    ).toEqual(['Nama', 'Email', 'Sejak', 'Tindakan'])
    expect(within(table).getByRole('button', { name: 'Cabut peran dari Siti Rahma' })).toBeVisible()
  })

  it('shows the no-access state without the permission', async () => {
    const settingsOnly: MeResponse = {
      ...meFixtures.employee,
      groupPermissions: ['org.group_settings.read'],
    }
    server.use(signedInAs(settingsOnly))
    renderRoute('/group/admins')

    expect(await screen.findByText('Tidak ada akses')).toBeVisible()
  })

  it('shows an error with a retry when the list cannot be loaded', async () => {
    server.use(
      http.get('/api/v1/group/role-assignments', () => problemResponse(500, 'INTERNAL_ERROR')),
    )
    renderRoute('/group/admins')

    expect(
      await screen.findByText(
        'Ups, ada kendala di server. Datamu aman. Coba lagi beberapa saat lagi, ya.',
      ),
    ).toBeVisible()
    expect(screen.getByRole('button', { name: 'Coba lagi' })).toBeVisible()
  })
})
