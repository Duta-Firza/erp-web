import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { HttpResponse, http } from 'msw'
import { describe, expect, it, vi } from 'vitest'
import type { EmployeeList } from '@/api/generated/model'
import { ids } from '@/test/fixtures'
import { employeeFixtures, employeeSummary } from '@/test/fixtures/employees'
import { server } from '@/test/msw/server'
import { renderWithProviders } from '@/test/render'
import { EmployeeSelectDialog } from './employee-picker'

function activeEmployees() {
  return (employeeFixtures().get(ids.df) ?? [])
    .filter((employee) => employee.status === 'active')
    .map(employeeSummary)
}

describe('EmployeeSelectDialog', () => {
  it('keeps the choices across searches and confirms them', async () => {
    const user = userEvent.setup()
    const queries: (string | null)[] = []
    server.use(
      http.get('/api/v1/employees', ({ request }) => {
        const query = new URL(request.url).searchParams.get('query')
        queries.push(query)
        const data = activeEmployees().filter(
          (employee) =>
            !query || employee.person.fullName.toLowerCase().includes(query.toLowerCase()),
        )
        return HttpResponse.json<EmployeeList>({ data, nextCursor: null })
      }),
    )
    const onConfirm = vi.fn()
    renderWithProviders(
      <EmployeeSelectDialog
        open
        onOpenChange={() => {}}
        title="Tetapkan ke pegawai"
        confirmLabel="Lanjut"
        onConfirm={onConfirm}
      />,
    )

    const dialog = await screen.findByRole('dialog', { name: 'Tetapkan ke pegawai' })
    const confirm = within(dialog).getByRole('button', { name: 'Lanjut' })
    expect(confirm).toBeDisabled()
    await user.click(await within(dialog).findByRole('checkbox', { name: 'Pilih Andi Wijaya' }))
    expect(within(dialog).getByText('1 dipilih')).toBeVisible()

    await user.type(within(dialog).getByRole('searchbox', { name: 'Cari pegawai' }), 'dewi')
    await waitFor(() => expect(queries).toContain('dewi'))
    await user.click(await within(dialog).findByRole('checkbox', { name: 'Pilih Dewi Lestari' }))
    expect(within(dialog).getByText('2 dipilih')).toBeVisible()

    await user.click(confirm)
    expect(onConfirm).toHaveBeenCalledWith([
      expect.objectContaining({ fullName: 'Andi Wijaya' }),
      expect.objectContaining({ fullName: 'Dewi Lestari' }),
    ])
  })

  it('stops at the maximum and says so', async () => {
    const user = userEvent.setup()
    server.use(
      http.get('/api/v1/employees', () =>
        HttpResponse.json<EmployeeList>({ data: activeEmployees(), nextCursor: null }),
      ),
    )
    renderWithProviders(
      <EmployeeSelectDialog
        open
        onOpenChange={() => {}}
        title="Pilih"
        max={1}
        confirmLabel="Lanjut"
        onConfirm={() => {}}
      />,
    )
    await user.click(await screen.findByRole('checkbox', { name: 'Pilih Andi Wijaya' }))
    expect(screen.getByText('Paling banyak 1 pegawai sekaligus.')).toBeVisible()
    expect(screen.getByRole('checkbox', { name: 'Pilih Dewi Lestari' })).toBeDisabled()
  })
})
