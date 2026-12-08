/*
 * Feedback (OPS-06) test data, typed with the generated models. Relative imports only: the e2e
 * project has no `@/` alias.
 */
import type { FeedbackDetail } from '../../api/generated/model'
import { ids } from './index'

export const feedbackIds = {
  dewiBug: '01938000-0000-7000-8000-00000000f001',
  rinaIdea: '01938000-0000-7000-8000-00000000f002',
} as const

const hoursAgo = (hours: number) => new Date(Date.now() - hours * 3_600_000).toISOString()

/** Dewi's bug report from DF (new, with a screenshot) and Rina's suggestion (in review). */
export function feedbackFixtures(): FeedbackDetail[] {
  const base = {
    adminNote: null,
    statusChangedAt: null,
    statusChangedBy: null,
    resolvedAt: null,
    context: {
      route: '/df/attendance',
      appVersion: '0.0.0',
      appRelease: 'erp-web@ebe477299191',
      device: {
        label: 'Chrome di Android',
        browser: 'Chrome 131',
        os: 'Android 14',
        kind: 'mobile',
      },
      viewport: { width: 412, height: 915 },
      displayMode: 'standalone',
      language: 'id',
      timezone: 'Asia/Jakarta',
      online: true,
      requestId: null,
      errorEventId: null,
    },
  } satisfies Partial<FeedbackDetail>
  return [
    {
      ...base,
      id: feedbackIds.dewiBug,
      category: 'bug',
      status: 'new',
      message:
        'Tombol Absen Pulang tidak muncul setelah saya absen masuk tadi pagi.\nSaya sudah coba muat ulang.',
      excerpt: 'Tombol Absen Pulang tidak muncul setelah saya absen masuk tadi pagi.',
      hasAttachment: true,
      attachment: {
        id: '01938000-0000-7000-8000-00000000f0a1',
        url: 'https://storage.e2e.test/erp/group/feedback_attachment/f0a1?X-Amz-Signature=e2e',
        mimeType: 'image/png',
        sizeBytes: 120_000,
      },
      reporter: {
        id: '01938000-0000-7000-8000-000000000013',
        fullName: 'Dewi Lestari',
        email: 'dewi@example.test',
        avatarUrl: null,
      },
      company: { id: ids.df, code: 'DF', displayName: 'Duta Firza' },
      createdAt: hoursAgo(2),
      updatedAt: hoursAgo(2),
    },
    {
      ...base,
      id: feedbackIds.rinaIdea,
      category: 'suggestion',
      status: 'in_review',
      message: 'Bisa tambahkan pengingat sebelum jam masuk?',
      excerpt: 'Bisa tambahkan pengingat sebelum jam masuk?',
      hasAttachment: false,
      attachment: null,
      reporter: {
        id: ids.member,
        fullName: 'Rina Wulandari',
        email: 'rina@example.test',
        avatarUrl: null,
      },
      company: null,
      createdAt: hoursAgo(30),
      updatedAt: hoursAgo(5),
      statusChangedAt: hoursAgo(5),
      statusChangedBy: { id: ids.superAdmin, fullName: 'Admin Grup' },
    },
  ]
}
