import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { HttpResponse, http } from 'msw'
import { describe, expect, it } from 'vitest'
import type {
  GroupUserDetail,
  MySession,
  MySessionList,
  RevokedSessions,
} from '@/api/generated/model'
import { meFixtures, userFixtures } from '@/test/fixtures'
import { problemResponse } from '@/test/msw/handlers'
import { server } from '@/test/msw/server'
import { renderRoute } from '@/test/render'

const now = new Date().toISOString()
const sessions: MySession[] = [
  {
    id: '01938000-0000-7000-8000-00000000c001',
    current: true,
    device: { label: 'Firefox · Linux', browser: 'Firefox', os: 'Linux', kind: 'desktop' },
    ip: '203.0.113.10',
    createdAt: now,
    lastSeenAt: now,
  },
  {
    id: '01938000-0000-7000-8000-00000000c002',
    current: false,
    device: { label: null, browser: null, os: null, kind: 'unknown' },
    ip: null,
    createdAt: now,
    lastSeenAt: now,
  },
]

describe('my sessions', () => {
  it('lists the sessions, the current one marked, and signs another one out', async () => {
    let list = sessions
    server.use(
      http.get('/api/v1/me/sessions', () => HttpResponse.json<MySessionList>({ data: list })),
      http.post('/api/v1/me/sessions/:id/revoke', ({ params }) => {
        list = list.filter((session) => session.id !== params.id)
        return new HttpResponse(null, { status: 204 })
      }),
    )
    const user = userEvent.setup()
    renderRoute('/account/sessions')

    const items = within(await screen.findByRole('list', { name: 'Sesi aktif' })).getAllByRole(
      'listitem',
    )
    expect(items).toHaveLength(2)
    expect(items[0]).toHaveTextContent('Firefox · Linux')
    expect(items[0]).toHaveTextContent('Perangkat ini')
    expect(within(items[0] as HTMLElement).queryByRole('button')).toBeNull()
    expect(items[1]).toHaveTextContent('Perangkat tidak dikenal')
    expect(items[1]).toHaveTextContent('IP tidak diketahui')

    await user.click(within(items[1] as HTMLElement).getByRole('button', { name: /^Keluar/ }))
    await user.click(
      within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Keluar' }),
    )
    expect(await screen.findByText('Perangkat tidak dikenal sudah dikeluarkan.')).toBeVisible()
    expect(
      await screen.findByText('Akunmu hanya masuk di perangkat ini. Semuanya aman.'),
    ).toBeVisible()
  })

  it('signs every other device out', async () => {
    server.use(
      http.get('/api/v1/me/sessions', () => HttpResponse.json<MySessionList>({ data: sessions })),
      http.post('/api/v1/me/sessions/revoke-others', () =>
        HttpResponse.json<RevokedSessions>({ revoked: 1 }),
      ),
    )
    const user = userEvent.setup()
    renderRoute('/account/sessions')
    await user.click(
      await screen.findByRole('button', { name: 'Keluar dari semua perangkat lain' }),
    )
    await user.click(
      within(await screen.findByRole('alertdialog')).getByRole('button', {
        name: 'Keluar dari semua perangkat lain',
      }),
    )
    expect(await screen.findByText('1 perangkat lain sudah dikeluarkan.')).toBeVisible()
  })

  it('explains a session that had already ended', async () => {
    server.use(
      http.get('/api/v1/me/sessions', () => HttpResponse.json<MySessionList>({ data: sessions })),
      http.post('/api/v1/me/sessions/:id/revoke', () => problemResponse(404, 'NOT_FOUND')),
    )
    const user = userEvent.setup()
    renderRoute('/account/sessions')
    const list = await screen.findByRole('list', { name: 'Sesi aktif' })
    await user.click(within(list).getByRole('button', { name: /^Keluar/ }))
    await user.click(
      within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Keluar' }),
    )
    expect(await screen.findByText('Sesi itu sudah berakhir.')).toBeVisible()
  })
})

describe('a group user', () => {
  const detail = (id: string, fullName: string): GroupUserDetail => ({
    id,
    email: `${id}@example.test`,
    fullName,
    status: 'active',
    lastLoginAt: null,
    avatarUrl: null,
    phone: null,
    locale: 'id',
    createdAt: now,
    groupRoles: [],
    companies: [],
    sessions: [],
    mfa: { enabled: false, required: false, enabledAt: null, viewerIsLastSuperAdmin: false },
  })

  it('offers no way to disable your own account', async () => {
    server.use(
      http.get('/api/v1/group/users/:id', () =>
        HttpResponse.json(detail(meFixtures.superAdmin.user.id, 'Admin Grup')),
      ),
    )
    renderRoute(`/group/users/${meFixtures.superAdmin.user.id}`)
    expect(await screen.findByRole('heading', { level: 1, name: 'Admin Grup' })).toBeVisible()
    expect(screen.getByText('Belum pernah masuk')).toBeVisible()
    // Without sessions there is nothing to manage on your own account.
    expect(screen.queryByRole('button', { name: 'Kelola akun' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Nonaktifkan akun' })).toBeNull()
  })

  it('says why the last super admin cannot be disabled', async () => {
    server.use(
      http.get('/api/v1/group/users/:id', () =>
        HttpResponse.json(detail(userFixtures.companyAdmin.id, 'Siti Rahma')),
      ),
      http.post('/api/v1/group/users/:id/disable', () => problemResponse(422, 'LAST_SUPER_ADMIN')),
    )
    const user = userEvent.setup()
    renderRoute(`/group/users/${userFixtures.companyAdmin.id}`)
    // On phones the actions are in a bottom sheet.
    await user.click(await screen.findByRole('button', { name: 'Kelola akun' }))
    await user.click(await screen.findByRole('button', { name: 'Nonaktifkan akun' }))
    await user.click(
      within(await screen.findByRole('alertdialog')).getByRole('button', {
        name: 'Nonaktifkan akun',
      }),
    )
    expect(await screen.findByText(/Ini Super Admin Grup aktif terakhir/)).toBeVisible()
  })
})
