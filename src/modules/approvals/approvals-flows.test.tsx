import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { HttpResponse, http } from 'msw'
import { describe, expect, it } from 'vitest'
import type {
  ApprovalDetail,
  ApprovalFlow,
  ApprovalFlowList,
  ApprovalSummary,
  SaveApprovalFlow,
} from '@/api/generated/model'
import { ApiProblem } from '@/api/problem'
import { i18n } from '@/i18n'
import { meFixtures, problem } from '@/test/fixtures'
import { approvalFlowFixtures, approvalIds, dewiLeaveApproval } from '@/test/fixtures/approvals'
import { signedInAs } from '@/test/msw/handlers'
import { server } from '@/test/msw/server'
import { renderRoute } from '@/test/render'
import { decisionErrorMessage } from './detail/decision-error'

const ta = i18n.getFixedT('id', 'approvals')
const tc = i18n.getFixedT('id', 'common')

function serveFlows() {
  let flows = approvalFlowFixtures()
  const saved: SaveApprovalFlow[] = []
  server.use(
    http.get('/api/v1/approval-flows', () => HttpResponse.json<ApprovalFlowList>(flows)),
    http.get('/api/v1/approval-flows/:type', ({ params }) => {
      const flow = flows.find((item) => item.requestType === params.type)
      return flow ? HttpResponse.json<ApprovalFlow>(flow) : HttpResponse.json(null, { status: 404 })
    }),
    http.put('/api/v1/approval-flows/:type', async ({ params, request }) => {
      const body = (await request.json()) as SaveApprovalFlow
      saved.push(body)
      const flow: ApprovalFlow = {
        ...(flows.find((item) => item.requestType === params.type) as ApprovalFlow),
        steps: body.steps.map((step) => ({
          resolver: step.resolver,
          label: step.resolver.type === 'role' ? 'HR Admin' : 'Atasan langsung',
        })),
        skipRepeatedApprover: body.skipRepeatedApprover,
        isDefault: false,
        warnings: [],
      }
      flows = flows.map((item) => (item.requestType === params.type ? flow : item))
      return HttpResponse.json<ApprovalFlow>(flow)
    }),
  )
  return saved
}

describe('approval flows', () => {
  it('lists each type with its chain, "Bawaan" and the warnings', async () => {
    serveFlows()
    renderRoute('/df/settings/approvals')
    const list = await screen.findByRole('list', { name: 'Alur per jenis pengajuan' })
    const cards = within(list).getAllByRole('link')
    expect(cards).toHaveLength(3)
    expect(cards[0]).toHaveTextContent('Cuti')
    expect(cards[0]).toHaveTextContent('Bawaan')
    expect(cards[2]).toHaveTextContent('Atasan langsung')
    expect(cards[2]).toHaveTextContent('Admin Perusahaan')
    expect(cards[2]).toHaveTextContent(
      'Langkah 2 akan dialihkan: belum ada yang memegang peran ini.',
    )
  })

  it('adds an HR Admin step and saves the flow for new requests', async () => {
    const saved = serveFlows()
    const user = userEvent.setup()
    renderRoute('/df/settings/approvals/leave_request')
    expect(await screen.findByRole('heading', { level: 1, name: 'Alur Cuti' })).toBeVisible()
    expect(await screen.findByText('Atasan langsung')).toBeVisible()

    await user.click(screen.getByRole('button', { name: 'Tambah langkah' }))
    const sheet = await screen.findByRole('dialog', { name: 'Tambah langkah' })
    await user.click(within(sheet).getByRole('radio', { name: 'Peran' }))
    await user.click(within(sheet).getByRole('button', { name: 'Terapkan' }))

    expect(await screen.findByText('HR Admin')).toBeVisible()
    await user.click(screen.getByRole('button', { name: 'Simpan' }))
    expect(
      await screen.findByText(
        'Alur persetujuan sudah disimpan. Pengajuan yang sedang berjalan tetap memakai alur lama.',
      ),
    ).toBeVisible()
    expect(saved).toEqual([
      {
        steps: [
          { resolver: { type: 'direct_manager' } },
          { resolver: { type: 'role', role: 'hr_admin' } },
        ],
        skipRepeatedApprover: true,
      },
    ])
  })

  it('refuses the same approver twice', async () => {
    serveFlows()
    const user = userEvent.setup()
    renderRoute('/df/settings/approvals/leave_request')
    await user.click(await screen.findByRole('button', { name: 'Tambah langkah' }))
    const sheet = await screen.findByRole('dialog', { name: 'Tambah langkah' })
    await user.click(within(sheet).getByRole('button', { name: 'Terapkan' }))
    expect(within(sheet).getByRole('alert')).toHaveTextContent(
      'Penyetuju ini sudah ada di langkah lain.',
    )
  })

  it('moves steps and keeps the last one', async () => {
    serveFlows()
    const user = userEvent.setup()
    renderRoute('/df/settings/approvals/attendance_correction')
    await user.click(await screen.findByRole('button', { name: 'Turunkan langkah 1' }))
    const rows = screen.getAllByText(/^Langkah \d$/)
    expect(rows).toHaveLength(2)
    expect(screen.getByRole('button', { name: 'Naikkan langkah 1' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Simpan' })).toBeEnabled()
  })
})

function serveApproval(detail: ApprovalDetail) {
  const decisions: unknown[] = []
  server.use(
    http.get('/api/v1/approvals/:id', () => HttpResponse.json<ApprovalDetail>(detail)),
    http.post('/api/v1/approvals/:id/approve', async ({ request }) => {
      decisions.push(await request.json())
      return HttpResponse.json<ApprovalSummary>({
        id: detail.id,
        requestType: detail.requestType,
        requestId: detail.requestId,
        status: 'pending',
        currentStep: 2,
        totalSteps: 2,
        pendingApprovers: [],
        needsAssignment: false,
      })
    }),
    http.post('/api/v1/approvals/:id/reject', () =>
      HttpResponse.json(
        {
          ...problem(409, 'APPROVAL_ALREADY_DECIDED'),
          approvalStatus: 'approved',
          decidedBy: { fullName: 'Andi Wijaya' },
          decidedAt: '2026-12-03T02:12:00Z',
        },
        { status: 409, headers: { 'Content-Type': 'application/problem+json' } },
      ),
    ),
  )
  return decisions
}

describe('approval detail', () => {
  it('shows the request, the steps and the history, and approves with a note', async () => {
    const decisions = serveApproval({
      ...dewiLeaveApproval(),
      can: { approve: true, reject: true, withdraw: false, reassign: false },
    })
    server.use(signedInAs(meFixtures.companyAdmin))
    const user = userEvent.setup()
    renderRoute(`/df/approvals/${approvalIds.dewiLeave}`)

    expect(await screen.findByRole('heading', { level: 1, name: 'Cuti tahunan' })).toBeVisible()
    expect(screen.getByText('Dewi Lestari')).toBeVisible()
    expect(screen.getByText('Sisa saldo setelah cuti')).toBeVisible()
    expect(screen.getByRole('link', { name: 'Lihat detail pengajuan' })).toHaveAttribute(
      'href',
      `/df/leave/requests/${approvalIds.dewiLeaveRequest}`,
    )
    expect(screen.getByText('Diajukan oleh Dewi Lestari')).toBeVisible()

    await user.click(screen.getByRole('button', { name: 'Setujui' }))
    const sheet = await screen.findByRole('dialog', { name: 'Setujui pengajuan?' })
    await user.type(within(sheet).getByLabelText(/Catatan/), 'Selamat berlibur.')
    await user.click(within(sheet).getByRole('button', { name: 'Setujui' }))
    expect(await screen.findByText('Pengajuan sudah disetujui.')).toBeVisible()
    expect(decisions).toEqual([{ step: 1, note: 'Selamat berlibur.' }])
  })

  it('needs a reason to reject, and says who decided first', async () => {
    serveApproval({
      ...dewiLeaveApproval(),
      can: { approve: true, reject: true, withdraw: false, reassign: false },
    })
    const user = userEvent.setup()
    renderRoute(`/df/approvals/${approvalIds.dewiLeave}`)
    await user.click(await screen.findByRole('button', { name: 'Tolak' }))
    const sheet = await screen.findByRole('dialog', { name: 'Tolak pengajuan?' })
    const reject = within(sheet).getByRole('button', { name: 'Tolak' })
    expect(reject).toBeDisabled()
    await user.type(within(sheet).getByLabelText(/Alasan penolakan/), 'Tim')
    expect(reject).toBeDisabled()
    await user.type(within(sheet).getByLabelText(/Alasan penolakan/), ' sedang penuh.')
    expect(reject).toBeEnabled()
    await user.click(reject)
    expect(await within(sheet).findByRole('alert')).toHaveTextContent(
      /Pengajuan ini sudah disetujui oleh Andi Wijaya pada 3 Des 2026/,
    )
  })

  it('hides the actions the caller may not take', async () => {
    serveApproval(dewiLeaveApproval())
    renderRoute(`/df/approvals/${approvalIds.dewiLeave}`)
    await screen.findByRole('heading', { level: 1, name: 'Cuti tahunan' })
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Setujui' })).toBeNull())
    expect(screen.queryByRole('button', { name: 'Batalkan pengajuan' })).toBeNull()
  })
})

describe('decisionErrorMessage', () => {
  it('falls back to the plain messages', () => {
    expect(
      decisionErrorMessage(ta, tc, new ApiProblem(problem(409, 'APPROVAL_ALREADY_DECIDED')), 'id'),
    ).toBe('Pengajuan ini sudah diputuskan.')
    expect(
      decisionErrorMessage(
        ta,
        tc,
        new ApiProblem(problem(409, 'LEAVE_BALANCE_INSUFFICIENT', 'Saldo tidak cukup lagi.')),
        'id',
      ),
    ).toBe('Saldo tidak cukup lagi.')
  })
})
