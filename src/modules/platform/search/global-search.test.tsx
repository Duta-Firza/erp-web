import { act, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { delay, HttpResponse, http } from 'msw'
import { describe, expect, it, vi } from 'vitest'
import type { DirectoryCard, DirectoryList, MeResponse } from '@/api/generated/model'
import { meFixtures } from '@/test/fixtures'
import { setViewportWidth } from '@/test/media'
import { signedInAs } from '@/test/msw/handlers'
import { server } from '@/test/msw/server'
import { renderRoute } from '@/test/render'

const andi: DirectoryCard = {
  employeeId: '01938000-0000-7000-8000-00000000a001',
  fullName: 'Andi Pratama',
  avatarUrl: null,
  department: null,
  primaryPosition: {
    id: '01938000-0000-7000-8000-00000000b001',
    code: 'ENG',
    title: 'Insinyur',
    archived: false,
  },
}

/** `GET /directory`, answering "andi" with Andi and anything else with nobody. */
function directoryApi(options: { slow?: string } = {}) {
  const queries: string[] = []
  server.use(
    http.get('/api/v1/directory', async ({ request }) => {
      const query = new URL(request.url).searchParams.get('query') ?? ''
      queries.push(query)
      if (query === options.slow) await delay(10_000)
      const data = query.toLowerCase().startsWith('andi') ? [andi] : []
      return HttpResponse.json<DirectoryList>({ data, nextCursor: null })
    }),
  )
  return { queries }
}

async function openWithShortcut(user: ReturnType<typeof userEvent.setup>) {
  await user.keyboard('{Control>}k{/Control}')
  return screen.findByRole('combobox', { name: 'Cari menu, rekan, atau bantuan' })
}

function options() {
  return screen.queryAllByRole('option').map((option) => option.textContent)
}

describe('global search', () => {
  it('opens with Ctrl+K and from the header field, and closes with Ctrl+K and Esc', async () => {
    setViewportWidth(1280)
    const user = userEvent.setup()
    server.use(signedInAs(meFixtures.companyAdmin))
    renderRoute('/df18')
    await screen.findByRole('heading', { level: 1, name: 'Beranda' })

    const input = await openWithShortcut(user)
    expect(input).toHaveFocus()
    await user.keyboard('{Control>}k{/Control}')
    await waitFor(() => expect(screen.queryByRole('combobox')).not.toBeInTheDocument())

    const banners = screen.getAllByRole('banner')
    const header = banners.at(-1)
    if (!header) throw new Error('content header not found')
    const field = within(header).getByRole('button', { name: 'Cari menu, rekan, atau bantuan' })
    expect(field).toHaveAttribute('aria-keyshortcuts')
    await user.click(field)
    expect(await screen.findByRole('combobox')).toHaveFocus()
    await user.keyboard('{Escape}')
    await waitFor(() => expect(screen.queryByRole('combobox')).not.toBeInTheDocument())
  })

  it('suggests the main menu, and opens a result with the keyboard', async () => {
    const user = userEvent.setup()
    server.use(signedInAs(meFixtures.companyAdmin))
    const { router } = renderRoute('/df18')
    await screen.findByRole('heading', { level: 1, name: 'Beranda' })

    const input = await openWithShortcut(user)
    expect(within(screen.getByRole('listbox')).getByRole('group', { name: 'Menu' })).toBeVisible()
    expect(options()[0]).toBe('Beranda')

    await user.type(input, 'izin')
    expect(options()[0]).toBe('Cuti')
    expect(screen.getByRole('option', { name: 'Cuti' })).toHaveAttribute('aria-selected', 'true')

    await user.clear(input)
    await user.type(input, 'pengaturan')
    const [first, second] = screen.getAllByRole('option')
    expect(first).toHaveAttribute('aria-selected', 'true')
    await user.keyboard('{ArrowDown}')
    expect(second).toHaveAttribute('aria-selected', 'true')
    expect(input).toHaveAttribute('aria-activedescendant', second?.id)
    await user.keyboard('{ArrowUp}{ArrowUp}')
    expect(screen.getAllByRole('option').at(-1)).toHaveAttribute('aria-selected', 'true')

    await user.clear(input)
    await user.type(input, 'kata sandi{Enter}')
    await waitFor(() => expect(router.state.location.pathname).toBe('/account/password'))
    expect(screen.queryByRole('combobox')).not.toBeInTheDocument()
  })

  it('offers only the pages the person can open', async () => {
    const user = userEvent.setup()
    server.use(signedInAs(meFixtures.member))
    directoryApi()
    renderRoute('/df18')
    await screen.findByRole('heading', { level: 1, name: 'Beranda' })

    const input = await openWithShortcut(user)
    await user.type(input, 'pegawai')
    expect(screen.queryByRole('option', { name: /^Pegawai/ })).not.toBeInTheDocument()
    await user.clear(input)
    await user.type(input, 'audit')
    expect(screen.queryByRole('option', { name: /^Log audit/ })).not.toBeInTheDocument()
  })

  it('finds colleagues of the company, links to their profile and to Direktori', async () => {
    const user = userEvent.setup()
    server.use(signedInAs(meFixtures.companyAdmin))
    const { queries } = directoryApi()
    const { router } = renderRoute('/df18')
    await screen.findByRole('heading', { level: 1, name: 'Beranda' })

    const input = await openWithShortcut(user)
    await user.type(input, 'andi')
    const people = await screen.findByRole('group', { name: 'Rekan kerja' })
    expect(await within(people).findByRole('option', { name: /Andi Pratama/ })).toHaveAttribute(
      'href',
      `/df18/directory/${andi.employeeId}`,
    )
    expect(
      within(people).getByRole('option', { name: 'Lihat semua di Direktori' }),
    ).toHaveAttribute('href', '/df18/directory?q=andi')
    // One request after the pause, not one per letter.
    expect(queries).toEqual(['andi'])

    await user.click(within(people).getByRole('option', { name: /Andi Pratama/ }))
    await waitFor(() =>
      expect(router.state.location.pathname).toBe(`/df18/directory/${andi.employeeId}`),
    )
  })

  it('never shows the answer to an older query', async () => {
    const user = userEvent.setup()
    server.use(signedInAs(meFixtures.companyAdmin))
    directoryApi({ slow: 'andix' })
    renderRoute('/df18')
    await screen.findByRole('heading', { level: 1, name: 'Beranda' })

    const input = await openWithShortcut(user)
    await user.type(input, 'andi')
    expect(await screen.findByRole('option', { name: /Andi Pratama/ })).toBeVisible()
    await user.type(input, 'x')
    expect(screen.queryByRole('option', { name: /Andi Pratama/ })).not.toBeInTheDocument()
    expect(await screen.findByText('Mencari rekan kerja…')).toBeVisible()
  })

  it('has no colleague group without the directory permission, or in the group area', async () => {
    const user = userEvent.setup()
    const noDirectory: MeResponse = structuredClone(meFixtures.member)
    for (const company of noDirectory.companies) {
      company.permissions = company.permissions.filter((code) => code !== 'people.directory.read')
    }
    server.use(signedInAs(noDirectory))
    const { queries } = directoryApi()
    renderRoute('/df18')
    await screen.findByRole('heading', { level: 1, name: 'Beranda' })

    const input = await openWithShortcut(user)
    await user.type(input, 'andi')
    expect(await screen.findByRole('heading', { name: 'Hmm, belum ketemu “andi”' })).toBeVisible()
    expect(screen.queryByRole('link', { name: 'Buka Direktori' })).not.toBeInTheDocument()
    expect(queries).toEqual([])
  })

  it('lists the group pages in the group area, without colleagues', async () => {
    const user = userEvent.setup()
    server.use(signedInAs(meFixtures.superAdmin))
    const { queries } = directoryApi()
    renderRoute('/group/companies')
    await screen.findByRole('heading', { level: 1 })

    const input = await openWithShortcut(user)
    await user.type(input, 'pengguna')
    expect(screen.getAllByRole('option')[0]).toHaveAccessibleName('Pengguna Kelola grup')
    expect(screen.getAllByRole('option')[0]).toHaveAttribute('href', '/group/users')
    await user.clear(input)
    await user.type(input, 'andi')
    await act(() => new Promise((resolve) => setTimeout(resolve, 300)))
    expect(screen.queryByRole('group', { name: 'Rekan kerja' })).not.toBeInTheDocument()
    expect(queries).toEqual([])
  })

  it('still finds menus and Bantuan offline, and says colleagues need a connection', async () => {
    const user = userEvent.setup()
    server.use(signedInAs(meFixtures.companyAdmin))
    directoryApi()
    renderRoute('/df18')
    await screen.findByRole('heading', { level: 1, name: 'Beranda' })
    const online = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false)
    act(() => {
      window.dispatchEvent(new Event('offline'))
    })

    const input = await openWithShortcut(user)
    await user.type(input, 'cuti')
    expect(screen.getByRole('option', { name: 'Cuti' })).toBeVisible()
    expect(screen.getByRole('group', { name: 'Bantuan' })).toBeVisible()
    expect(screen.getByText('Rekan kerja bisa dicari saat kamu online.')).toBeVisible()
    online.mockRestore()
  })

  it('shows a colleague error with "Coba lagi", and keeps the other groups', async () => {
    const user = userEvent.setup()
    server.use(signedInAs(meFixtures.companyAdmin))
    let fail = true
    server.use(
      http.get('/api/v1/directory', () =>
        fail
          ? HttpResponse.json({ status: 500 }, { status: 500 })
          : HttpResponse.json<DirectoryList>({ data: [andi], nextCursor: null }),
      ),
    )
    renderRoute('/df18')
    await screen.findByRole('heading', { level: 1, name: 'Beranda' })

    const input = await openWithShortcut(user)
    await user.type(input, 'absen')
    expect(await screen.findByText('Rekan kerja belum bisa dicari.')).toBeVisible()
    expect(screen.getByRole('option', { name: 'Absensi' })).toBeVisible()

    fail = false
    await user.click(screen.getByRole('option', { name: 'Coba lagi' }))
    expect(await screen.findByRole('option', { name: /Andi Pratama/ })).toBeVisible()
  })

  it('opens from the search icon on phones', async () => {
    setViewportWidth(360)
    const user = userEvent.setup()
    server.use(signedInAs(meFixtures.companyAdmin))
    renderRoute('/df18')
    await screen.findByRole('heading', { level: 1, name: 'Beranda' })

    const [topBar] = screen.getAllByRole('banner')
    if (!topBar) throw new Error('top app bar not found')
    await user.click(within(topBar).getByRole('button', { name: 'Cari' }))
    expect(await screen.findByRole('combobox')).toHaveFocus()
    await user.click(screen.getByRole('button', { name: 'Batal' }))
    await waitFor(() => expect(screen.queryByRole('combobox')).not.toBeInTheDocument())
  })
})
