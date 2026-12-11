import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { HttpResponse, http } from 'msw'
import { describe, expect, it } from 'vitest'
import type {
  ApprovalList,
  ApprovalListItem,
  ApprovalSummary,
  ApprovalsSummary,
  BulkApproveResult,
  MyApprovalsSummary,
} from '@/api/generated/model'
import { companyNavItems } from '@/app/navigation'
import { i18n } from '@/i18n'
import { ids, meFixtures } from '@/test/fixtures'
import {
  approvalIds,
  approvalListItemOf,
  dewiLeaveApproval,
  jokoCorrectionApproval,
} from '@/test/fixtures/approvals'
import { setViewportWidth } from '@/test/media'
import { signedInAs } from '@/test/msw/handlers'
import { server } from '@/test/msw/server'
import { renderRoute, renderWithProviders } from '@/test/render'
import { waitingTime } from './inbox/approval-card'
import { BulkResults } from './inbox/bulk-approve-dialog'

const ta = i18n.getFixedT('id', 'approvals')

function serveInbox(initial: ApprovalListItem[]) {
  let items = initial
  const approved: string[] = []
  server.use(
    http.get('/api/v1/approvals/inbox', ({ request }) => {
      const type = new URL(request.url).searchParams.get('requestType')
      return HttpResponse.json<ApprovalList>({
        data: items.filter((item) => !type || item.requestType === type),
        nextCursor: null,
      })
    }),
    http.get('/api/v1/approvals/summary', () =>
      HttpResponse.json<ApprovalsSummary>({
        pending: items.length,
        byType: [
          {
            requestType: 'leave_request',
            count: items.filter((i) => i.requestType === 'leave_request').length,
          },
          {
            requestType: 'attendance_correction',
            count: items.filter((i) => i.requestType === 'attendance_correction').length,
          },
        ],
        canApprove: true,
      }),
    ),
    http.post('/api/v1/approvals/:id/approve', ({ params }) => {
      approved.push(String(params.id))
      items = items.filter((item) => item.id !== params.id)
      return HttpResponse.json<ApprovalSummary>({
        id: String(params.id),
        requestType: 'leave_request',
        requestId: approvalIds.dewiLeaveRequest,
        status: 'pending',
        currentStep: 2,
        totalSteps: 2,
        pendingApprovers: [],
        needsAssignment: false,
      })
    }),
  )
  return approved
}

describe('the approvals inbox', () => {
  it('shows each request with its facts and approves one from its card on a phone', async () => {
    const approved = serveInbox([
      approvalListItemOf(dewiLeaveApproval()),
      approvalListItemOf(jokoCorrectionApproval()),
    ])
    server.use(signedInAs(meFixtures.companyAdmin))
    const user = userEvent.setup()
    renderRoute('/df/approvals')

    const list = await screen.findByRole('list', { name: 'Daftar pengajuan' })
    const cards = within(list).getAllByRole('article')
    expect(cards).toHaveLength(2)
    expect(cards[0]).toHaveTextContent('Dewi Lestari')
    expect(cards[0]).toHaveTextContent('Staf Akuntansi')
    expect(cards[0]).toHaveTextContent('Cuti · Langkah 1 dari 2')
    expect(cards[0]).toHaveTextContent('Cuti tahunan')
    expect(cards[0]).toHaveTextContent('21–23 Des 2026')
    expect(cards[0]).toHaveTextContent('Menunggu 2 hari')
    expect(await screen.findByRole('radio', { name: 'Cuti (1)' })).toBeInTheDocument()

    await user.click(within(cards[0] as HTMLElement).getByRole('button', { name: 'Setujui' }))
    const sheet = await screen.findByRole('dialog', { name: 'Setujui pengajuan?' })
    await user.click(within(sheet).getByRole('button', { name: 'Setujui' }))
    expect(await screen.findByText('Pengajuan sudah disetujui.')).toBeVisible()
    expect(approved).toEqual([approvalIds.dewiLeave])
    await waitFor(() => expect(within(list).getAllByRole('article')).toHaveLength(1))
  })

  it("asks for the list and the types once: the route's loaders and the page share them (OPS-08)", async () => {
    serveInbox([approvalListItemOf(dewiLeaveApproval())])
    const asked: string[] = []
    server.use(
      signedInAs(meFixtures.companyAdmin),
      http.get('/api/v1/approvals/inbox', ({ request }) => {
        asked.push(`inbox?${new URL(request.url).searchParams.toString()}`)
        return HttpResponse.json<ApprovalList>({
          data: [approvalListItemOf(dewiLeaveApproval())],
          nextCursor: null,
        })
      }),
      http.get('/api/v1/approval-request-types', () => {
        asked.push('types')
        return HttpResponse.json([{ type: 'leave_request' }, { type: 'attendance_correction' }])
      }),
    )
    renderRoute('/df/approvals')

    await screen.findByRole('list', { name: 'Daftar pengajuan' })
    expect(asked.sort()).toEqual(['inbox?view=pending&limit=20', 'types'])
  })

  it('says when nothing waits', async () => {
    serveInbox([])
    renderRoute('/df/approvals')
    expect(await screen.findByRole('heading', { name: 'Semua beres!' })).toBeVisible()
    expect(screen.getByText('Tidak ada pengajuan yang menunggu persetujuanmu.')).toBeVisible()
    expect(document.querySelector('svg[data-pose="happy"]')).toBeInTheDocument()
  })

  it('selects rows on desktop for "Setujui (N)"', async () => {
    setViewportWidth(1280)
    serveInbox([
      approvalListItemOf(dewiLeaveApproval()),
      approvalListItemOf(jokoCorrectionApproval()),
    ])
    const user = userEvent.setup()
    renderRoute('/df/approvals')
    await user.click(await screen.findByRole('checkbox', { name: 'Pilih semua yang tampil' }))
    expect(screen.getByRole('button', { name: 'Setujui (2)' })).toBeVisible()
  })
})

describe('bulk results', () => {
  it('counts the approved and lists each failure with its reason', () => {
    const items = [
      approvalListItemOf(dewiLeaveApproval()),
      approvalListItemOf(jokoCorrectionApproval()),
    ]
    const result: BulkApproveResult = {
      results: [
        { id: approvalIds.dewiLeave, result: 'advanced', code: null, detail: null },
        {
          id: approvalIds.jokoCorrection,
          result: 'failed',
          code: 'APPROVAL_ALREADY_DECIDED',
          detail: 'Pengajuan ini sudah disetujui.',
        },
      ],
    }
    renderWithProviders(<BulkResults result={result} items={items} />)
    expect(screen.getByRole('status')).toHaveTextContent('1 disetujui, 1 gagal')
    expect(screen.getByText('Joko Susilo · Koreksi absensi')).toBeVisible()
    expect(screen.getByText('Pengajuan ini sudah disetujui.')).toBeVisible()
  })

  it('celebrates with BILO when every request was approved', () => {
    const items = [
      approvalListItemOf(dewiLeaveApproval()),
      approvalListItemOf(jokoCorrectionApproval()),
    ]
    const result: BulkApproveResult = {
      results: items.map((item) => ({
        id: item.id,
        result: 'advanced' as const,
        code: null,
        detail: null,
      })),
    }
    const { container } = renderWithProviders(<BulkResults result={result} items={items} />)
    expect(screen.getByRole('heading', { name: 'Semua beres!' })).toBeVisible()
    expect(screen.getByRole('status')).toHaveTextContent('2 pengajuan sudah disetujui.')
    expect(container.querySelector('svg[data-pose="happy"]')).toBeInTheDocument()
  })
})

describe('waiting time', () => {
  it('reads in hours, then days', () => {
    const now = Date.parse('2026-12-03T10:00:00Z')
    expect(waitingTime(ta, '2026-12-03T09:30:00Z', now)).toBe('kurang dari 1 jam')
    expect(waitingTime(ta, '2026-12-03T05:00:00Z', now)).toBe('5 jam')
    expect(waitingTime(ta, '2026-12-01T09:00:00Z', now)).toBe('2 hari')
  })
})

describe('the "Persetujuan" tab', () => {
  it('follows canApprove from /me and carries the waiting count', () => {
    const siti = meFixtures.companyAdmin
    const df = siti.companies.find((company) => company.id === ids.df)
    if (!df) throw new Error('DF missing')
    const withCount = companyNavItems(siti, df, 3).find((item) => item.id === 'approvals')
    expect(withCount?.badge).toBe(3)
    expect(
      companyNavItems(siti, { ...df, canApprove: false }).some((item) => item.id === 'approvals'),
    ).toBe(false)
  })

  it('shows the count on the tab', async () => {
    server.use(
      signedInAs(meFixtures.companyAdmin),
      http.get('/api/v1/approvals/summary', () =>
        HttpResponse.json<ApprovalsSummary>({ pending: 3, byType: [], canApprove: true }),
      ),
    )
    renderRoute('/df')
    expect(
      (await screen.findAllByRole('link', { name: 'Persetujuan, 3 menunggu' })).length,
    ).toBeGreaterThan(0)
  })
})

describe('the company switcher', () => {
  it('shows the waiting count of the other companies', async () => {
    server.use(
      signedInAs(meFixtures.companyAdmin),
      http.get('/api/v1/me/approvals/summary', () =>
        HttpResponse.json<MyApprovalsSummary>([
          { companyId: ids.df, pending: 1 },
          { companyId: ids.df18, pending: 2 },
        ]),
      ),
    )
    const user = userEvent.setup()
    renderRoute('/df')
    await screen.findByRole('heading', { level: 1, name: 'Beranda' })
    await user.click(screen.getAllByRole('button', { name: /Ganti perusahaan/ })[0] as HTMLElement)
    const df18 = await screen.findByRole('button', { name: /Duta Firza 18/ })
    expect(df18).toHaveAccessibleName(/2 menunggu persetujuan/)
    // The active company (DF) shows no count of its own.
    const df = screen.getByRole('button', { current: true })
    expect(df).not.toHaveAccessibleName(/menunggu/)
  })
})

describe('"Pengajuan"', () => {
  it('lists my requests with who they wait for, and withdraws one', async () => {
    let items = [approvalListItemOf(dewiLeaveApproval())]
    const withdrawn: string[] = []
    server.use(
      signedInAs(meFixtures.companyAdmin),
      http.get('/api/v1/approvals/mine', () =>
        HttpResponse.json<ApprovalList>({ data: items, nextCursor: null }),
      ),
      http.post('/api/v1/approvals/:id/withdraw', ({ params }) => {
        withdrawn.push(String(params.id))
        items = items.map((item) => ({ ...item, status: 'cancelled' as const }))
        return HttpResponse.json<ApprovalSummary>({
          id: String(params.id),
          requestType: 'leave_request',
          requestId: approvalIds.dewiLeaveRequest,
          status: 'cancelled',
          currentStep: null,
          totalSteps: 2,
          pendingApprovers: [],
          needsAssignment: false,
        })
      }),
    )
    const user = userEvent.setup()
    renderRoute('/df/requests')
    const list = await screen.findByRole('list', { name: 'Pengajuan saya' })
    expect(list).toHaveTextContent('Menunggu persetujuan Siti Rahma (langkah 1 dari 2)')
    await user.click(within(list).getByRole('button', { name: 'Batalkan pengajuan' }))
    await user.click(
      within(await screen.findByRole('alertdialog')).getByRole('button', {
        name: 'Batalkan pengajuan',
      }),
    )
    expect(await screen.findByText('Pengajuan sudah dibatalkan.')).toBeVisible()
    expect(withdrawn).toEqual([approvalIds.dewiLeave])
    expect(await within(list).findByText('Dibatalkan')).toBeVisible()
  })

  it('offers the request types under "Ajukan"', async () => {
    server.use(
      http.get('/api/v1/approvals/mine', () =>
        HttpResponse.json<ApprovalList>({ data: [], nextCursor: null }),
      ),
    )
    const user = userEvent.setup()
    renderRoute('/df/requests')
    expect(await screen.findByText('Belum ada pengajuan')).toBeVisible()
    expect(document.querySelector('svg[data-pose="empty"]')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Ajukan' }))
    const sheet = await screen.findByRole('dialog', { name: 'Ajukan' })
    expect(within(sheet).getByText('Cuti')).toBeVisible()
    expect(within(sheet).getByText('Koreksi absensi')).toBeVisible()
  })
})
