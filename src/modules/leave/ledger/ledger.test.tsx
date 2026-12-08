import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { HttpResponse, http } from 'msw'
import { describe, expect, it } from 'vitest'
import type { LeaveReconciliationLatest, LeaveTypeList } from '@/api/generated/model'
import {
  annualLedgerFixture,
  leaveTypeFixtures,
  reconciliationFixture,
} from '@/test/fixtures/leave'
import { server } from '@/test/msw/server'
import { renderRoute, renderWithProviders } from '@/test/render'
import { LedgerList, signedDays } from './ledger-list'

describe('the ledger list', () => {
  it('groups the entries by month with the signed days and the running balance', () => {
    renderWithProviders(<LedgerList ledger={annualLedgerFixture()} table={false} />)
    const ledger = screen.getByRole('region', { name: 'Mutasi saldo' })
    expect(within(ledger).getByRole('heading', { name: 'Januari 2026' })).toBeVisible()
    expect(within(ledger).getByText('Hak cuti 2026')).toBeVisible()
    expect(within(ledger).getByText('+12')).toBeVisible()
    expect(within(ledger).getByText('Saldo 15')).toBeVisible()
    expect(within(ledger).getByText(/Koreksi cuti yang tercatat di sistem lama\./)).toBeVisible()
  })

  it('formats signed days', () => {
    expect(signedDays(12, 'id')).toBe('+12')
    expect(signedDays(-0.5, 'id')).toBe('−0,5')
    expect(signedDays(1.5, 'en')).toBe('+1.5')
  })
})

describe('the reconciliation', () => {
  it('shows the last run and its issues, and runs again', async () => {
    let latest: LeaveReconciliationLatest = reconciliationFixture()
    server.use(
      http.get('/api/v1/leave/reconciliation', () =>
        HttpResponse.json<LeaveReconciliationLatest>(latest),
      ),
      http.get('/api/v1/leave-types', () => HttpResponse.json<LeaveTypeList>(leaveTypeFixtures())),
      http.post('/api/v1/leave/reconciliation/run', () => {
        latest = {
          latest: {
            ...(reconciliationFixture().latest as NonNullable<LeaveReconciliationLatest['latest']>),
            issues: [],
            issueCount: 0,
          },
        }
        return HttpResponse.json({ runId: 'r-2' }, { status: 202 })
      }),
    )
    const user = userEvent.setup()
    renderRoute('/df/leave/manage/reconciliation')
    expect(await screen.findByText('Semua saldo cocok')).toBeVisible()
    expect(screen.getByText('1 peringatan')).toBeVisible()
    expect(screen.getByText('Saldo −1 hari di bawah batas minus 0 hari.')).toBeVisible()
    expect(screen.getByText(/Cuti tahunan · 1 Jan 2026/)).toBeVisible()
    await user.click(screen.getByRole('button', { name: 'Jalankan sekarang' }))
    expect(await screen.findByText(/Rekonsiliasi sedang berjalan/)).toBeVisible()
  })
})
