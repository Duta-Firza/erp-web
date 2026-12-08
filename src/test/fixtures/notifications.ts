/*
 * Notifications (PLT-04) for the unit tests and the e2e mock, typed with the generated models.
 * Relative imports only: the e2e project has no `@/` alias.
 */
import type {
  Notification,
  NotificationPreference,
  PushSubscription as PushSubscriptionRow,
} from '../../api/generated/model'
import { ids } from './index'

const minutesAgo = (minutes: number) => new Date(Date.now() - minutes * 60_000).toISOString()

/** Three notifications: a DF18 approval (unread), a DF decision (unread) and a read reminder. */
export function notificationFixtures(): Notification[] {
  return [
    {
      id: '01938000-0000-7000-8000-00000000f001',
      type: 'approval.requested',
      category: 'approvals',
      title: 'Persetujuan baru',
      body: 'Andi Pratama mengajukan cuti untuk 10–12 Des 2026.',
      url: '/df18/attendance',
      company: { id: ids.df18, code: 'DF18', displayName: 'Duta Firza 18' },
      createdAt: minutesAgo(5),
      readAt: null,
    },
    {
      id: '01938000-0000-7000-8000-00000000f002',
      type: 'approval.decided',
      category: 'requests',
      title: 'Pengajuan disetujui',
      body: 'Cutimu untuk 24 Des 2026 disetujui oleh Sari Dewi.',
      url: '/df/requests',
      company: { id: ids.df, code: 'DF', displayName: 'Duta Firza' },
      createdAt: minutesAgo(90),
      readAt: null,
    },
    {
      id: '01938000-0000-7000-8000-00000000f003',
      type: 'attendance.clock_out_reminder',
      category: 'attendance',
      title: 'Jangan lupa absen pulang',
      body: 'Kamu belum absen pulang hari ini. Jangan lupa absen pulang setelah selesai bekerja, ya.',
      url: '/df/attendance',
      company: { id: ids.df, code: 'DF', displayName: 'Duta Firza' },
      createdAt: minutesAgo(60 * 26),
      readAt: minutesAgo(60 * 25),
    },
  ]
}

function preference(
  type: string,
  category: NotificationPreference['category'],
  inApp: boolean,
  email: boolean,
  push: boolean,
  emailLocked = false,
): NotificationPreference {
  return {
    type,
    category,
    inApp,
    email: { value: email, default: email, locked: emailLocked },
    push: { value: push, default: push, locked: false },
  }
}

/** The Phase 3 defaults for a person who changed nothing (PLT-04). */
export function notificationPreferenceFixtures(): NotificationPreference[] {
  return [
    preference('approval.requested', 'approvals', true, true, true),
    preference('approval.reminder', 'approvals', false, true, true),
    preference('approval.cancelled', 'approvals', true, false, false),
    preference('approval.decided', 'requests', true, true, true),
    preference('attendance.clock_out_reminder', 'attendance', true, true, true),
    // OPS-05: its email cannot be turned off.
    preference('account.security', 'account', true, true, false, true),
  ]
}

/** A phone that receives push, besides this browser. */
export function pushSubscriptionFixtures(): PushSubscriptionRow[] {
  return [
    {
      id: '01938000-0000-7000-8000-00000000e002',
      current: false,
      device: { label: 'Chrome · Android', kind: 'mobile' },
      createdAt: minutesAgo(60 * 24 * 3),
      lastSuccessAt: minutesAgo(30),
    },
  ]
}
