import { screen } from '@testing-library/react'
import { HttpResponse, http } from 'msw'
import { describe, expect, it } from 'vitest'
import type { ApprovalsSummary, MeResponse } from '@/api/generated/model'
import { ids, meFixtures } from '@/test/fixtures'
import { signedInAs } from '@/test/msw/handlers'
import { server } from '@/test/msw/server'
import { renderRoute } from '@/test/render'
import { dayPeriod, firstName, waitingApprovals } from './home-greeting'

/** A local time on an arbitrary day: the greeting reads the device's clock. */
function at(hours: number, minutes = 0): Date {
  return new Date(2026, 11, 8, hours, minutes)
}

describe('dayPeriod', () => {
  it('says pagi from 04:00 until 10:59', () => {
    expect(dayPeriod(at(4))).toBe('morning')
    expect(dayPeriod(at(7, 30))).toBe('morning')
    expect(dayPeriod(at(10, 59))).toBe('morning')
  })

  it('says siang from 11:00 until 14:59', () => {
    expect(dayPeriod(at(11))).toBe('afternoon')
    expect(dayPeriod(at(14, 59))).toBe('afternoon')
  })

  it('says sore from 15:00 until 17:59', () => {
    expect(dayPeriod(at(15))).toBe('evening')
    expect(dayPeriod(at(17, 59))).toBe('evening')
  })

  it('says malam from 18:00 until 03:59', () => {
    expect(dayPeriod(at(18))).toBe('night')
    expect(dayPeriod(at(23, 59))).toBe('night')
    expect(dayPeriod(at(0))).toBe('night')
    expect(dayPeriod(at(3, 59))).toBe('night')
  })
})

describe('firstName', () => {
  it('takes the first word of the full name', () => {
    expect(firstName('Dewi Lestari')).toBe('Dewi')
    expect(firstName('  Budi   Santoso ')).toBe('Budi')
    expect(firstName('Siti')).toBe('Siti')
  })
})

describe('waitingApprovals', () => {
  it('counts only for approvers with something waiting', () => {
    expect(waitingApprovals(true, 3)).toBe(3)
    expect(waitingApprovals(true, 0)).toBe(0)
    expect(waitingApprovals(true, undefined)).toBe(0)
    expect(waitingApprovals(false, 3)).toBe(0)
  })
})

/** Siti in DF, with `canApprove` as given. */
function sitiWith(canApprove: boolean): MeResponse {
  const siti = meFixtures.companyAdmin
  return {
    ...siti,
    companies: siti.companies.map((company) =>
      company.id === ids.df ? { ...company, canApprove } : company,
    ),
  }
}

const greeting = /^Selamat (pagi|siang|sore|malam), Siti!$/

describe('the Home greeting', () => {
  it('greets by first name and mentions the approvals waiting, with a link to the inbox', async () => {
    server.use(
      signedInAs(sitiWith(true)),
      http.get('/api/v1/approvals/summary', () =>
        HttpResponse.json<ApprovalsSummary>({ pending: 3, byType: [], canApprove: true }),
      ),
    )
    renderRoute('/df')
    expect(await screen.findByText(greeting)).toBeVisible()
    expect(await screen.findByText('Ada 3 pengajuan yang menunggu persetujuanmu.')).toBeVisible()
    expect(screen.getByRole('link', { name: 'Buka Persetujuan' })).toHaveAttribute(
      'href',
      '/df/approvals',
    )
  })

  it('wishes a good day when nothing is waiting', async () => {
    server.use(
      signedInAs(sitiWith(true)),
      http.get('/api/v1/approvals/summary', () =>
        HttpResponse.json<ApprovalsSummary>({ pending: 0, byType: [], canApprove: true }),
      ),
    )
    renderRoute('/df')
    expect(await screen.findByText(greeting)).toBeVisible()
    expect(await screen.findByText('Semoga harimu lancar!')).toBeVisible()
    expect(screen.queryByRole('link', { name: 'Buka Persetujuan' })).not.toBeInTheDocument()
  })

  it('does not ask for the count without canApprove', async () => {
    let asked = false
    server.use(
      signedInAs(sitiWith(false)),
      http.get('/api/v1/approvals/summary', () => {
        asked = true
        return HttpResponse.json<ApprovalsSummary>({ pending: 3, byType: [], canApprove: true })
      }),
    )
    renderRoute('/df')
    expect(await screen.findByText('Semoga harimu lancar!')).toBeVisible()
    expect(asked).toBe(false)
  })
})
