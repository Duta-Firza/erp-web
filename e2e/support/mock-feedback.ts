import type {
  CreatedFeedback,
  CreateFeedbackRequest,
  FeedbackDetail,
  FeedbackList,
  FeedbackSummary,
  MyFeedbackList,
  UpdateFeedbackRequest,
} from '../../src/api/generated/model'
import { type MockApi, problemResponse } from './api'
import { fieldProblem } from './mock-work-locations'

/**
 * Feedback (OPS-06): "Kirim masukan" (with the rate limit and the screenshot rule), "Masukan saya",
 * and the group inbox with its summary, detail and status changes.
 */
export function registerFeedback(api: MockApi): void {
  const listItem = (item: FeedbackDetail) => ({
    id: item.id,
    category: item.category,
    status: item.status,
    excerpt: item.excerpt,
    hasAttachment: item.hasAttachment,
    reporter: {
      id: item.reporter.id,
      fullName: item.reporter.fullName,
      avatarUrl: item.reporter.avatarUrl,
    },
    company: item.company,
    createdAt: item.createdAt,
  })

  api.on('POST', '/api/v1/feedback', ({ body }) => {
    const me = api.me
    if (!me) return problemResponse(401, 'UNAUTHENTICATED')
    if (api.feedbackRateLimited) {
      return problemResponse(429, 'RATE_LIMITED', { 'Retry-After': '1200' })
    }
    const input = body as CreateFeedbackRequest
    const message = input.message.trim()
    if (message.length < 10 || message.length > 2000) return fieldProblem('too_small', 'message')
    if (/[?#]/.test(input.context.route)) return fieldProblem('invalid_string', 'context.route')
    const file = input.attachmentFileId ? api.files.get(input.attachmentFileId) : undefined
    if (input.attachmentFileId && file?.purpose !== 'feedback_attachment') {
      return problemResponse(422, 'FEEDBACK_ATTACHMENT_INVALID')
    }
    api.feedbackRequests.push(input)
    const company = input.context.companyId
      ? me.companies.find((candidate) => candidate.id === input.context.companyId)
      : undefined
    const now = new Date().toISOString()
    const created: FeedbackDetail = {
      id: `01938000-0000-7000-8000-${String(api.feedback.length + 1).padStart(12, '0')}`,
      category: input.category,
      status: 'new',
      message,
      excerpt: message.split('\n')[0]?.slice(0, 140) ?? '',
      adminNote: null,
      hasAttachment: Boolean(file),
      attachment:
        file && input.attachmentFileId
          ? {
              id: input.attachmentFileId,
              url: file.url,
              mimeType: file.mimeType,
              sizeBytes: file.body.length,
            }
          : null,
      reporter: {
        id: me.user.id,
        fullName: me.user.fullName,
        email: me.user.email,
        avatarUrl: me.user.avatarUrl,
      },
      company: company
        ? { id: company.id, code: company.code, displayName: company.displayName }
        : null,
      context: {
        route: input.context.route,
        appVersion: input.context.appVersion,
        appRelease: input.context.appRelease ?? null,
        device: { label: null, browser: 'Chrome', os: null, kind: 'desktop' },
        viewport: input.context.viewport,
        displayMode: input.context.displayMode,
        language: input.context.language,
        timezone: input.context.timezone,
        online: input.context.online,
        requestId: input.context.requestId ?? null,
        errorEventId: input.context.errorEventId ?? null,
      },
      statusChangedAt: null,
      statusChangedBy: null,
      resolvedAt: null,
      createdAt: now,
      updatedAt: now,
    }
    api.feedback = [created, ...api.feedback]
    return { status: 201, json: { id: created.id } satisfies CreatedFeedback }
  })

  api.on('GET', '/api/v1/me/feedback', () => {
    const me = api.me
    if (!me) return problemResponse(401, 'UNAUTHENTICATED')
    const data = api.feedback
      .filter((item) => item.reporter.id === me.user.id)
      .map((item) => ({
        id: item.id,
        category: item.category,
        status: item.status,
        excerpt: item.excerpt,
        createdAt: item.createdAt,
        resolvedAt: item.resolvedAt,
      }))
    return { json: { data, nextCursor: null } satisfies MyFeedbackList }
  })

  api.on('GET', '/api/v1/group/feedback', ({ url }) =>
    api.requireGroup('platform.feedback.read', () => {
      const statuses = (url.searchParams.get('status') ?? 'new,in_review').split(',')
      const category = url.searchParams.get('category')
      const companyId = url.searchParams.get('companyId')
      const data = api.feedback
        .filter((item) => statuses.includes(item.status))
        .filter((item) => !category || item.category === category)
        .filter((item) => !companyId || item.company?.id === companyId)
        .map(listItem)
      return { json: { data, nextCursor: null } satisfies FeedbackList }
    }),
  )

  api.on('GET', '/api/v1/group/feedback/:id', ({ params }) =>
    api.requireGroup('platform.feedback.read', () => {
      const item = api.feedback.find((candidate) => candidate.id === params.id)
      return item ? { json: item satisfies FeedbackDetail } : problemResponse(404, 'NOT_FOUND')
    }),
  )

  api.on('PATCH', '/api/v1/group/feedback/:id', ({ params, body }) =>
    api.requireGroup('platform.feedback.manage', () => {
      const me = api.me
      const index = api.feedback.findIndex((candidate) => candidate.id === params.id)
      const item = api.feedback[index]
      if (!me || !item) return problemResponse(404, 'NOT_FOUND')
      const input = body as UpdateFeedbackRequest
      const now = new Date().toISOString()
      const statusChanged = input.status !== undefined && input.status !== item.status
      const updated: FeedbackDetail = {
        ...item,
        ...(input.status !== undefined && { status: input.status }),
        ...(input.adminNote !== undefined && { adminNote: input.adminNote }),
        ...(statusChanged && {
          statusChangedAt: now,
          statusChangedBy: { id: me.user.id, fullName: me.user.fullName },
          resolvedAt: input.status === 'done' ? now : null,
        }),
        updatedAt: now,
      }
      api.feedback = api.feedback.map((candidate, at) => (at === index ? updated : candidate))
      return { json: updated satisfies FeedbackDetail }
    }),
  )
  // Registered last: a later route wins, and `summary` must not match `:id`.
  api.on('GET', '/api/v1/group/feedback/summary', () =>
    api.requireGroup('platform.feedback.read', () => ({
      json: {
        new: api.feedback.filter((item) => item.status === 'new').length,
        inReview: api.feedback.filter((item) => item.status === 'in_review').length,
      } satisfies FeedbackSummary,
    })),
  )
}
