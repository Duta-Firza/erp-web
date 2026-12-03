import type { TFunction } from 'i18next'
import {
  type LucideIcon,
  MonitorIcon,
  MonitorSmartphoneIcon,
  SmartphoneIcon,
  TabletIcon,
} from 'lucide-react'
import type { DeviceKind, SessionDevice } from '@/api/generated/model'
import { formatDateTime } from '@/lib/format'
import { relativeTime } from '@/modules/platform/audit/audit-range'

const deviceIcons: Record<DeviceKind, LucideIcon> = {
  desktop: MonitorIcon,
  mobile: SmartphoneIcon,
  tablet: TabletIcon,
  unknown: MonitorSmartphoneIcon,
}

/** The icon of a session's device (IAM-04), from the kind the API parsed from the user agent. */
export function DeviceIcon({ device }: { device: SessionDevice }) {
  const Icon = deviceIcons[device.kind]
  return <Icon aria-hidden="true" />
}

/** "Chrome · Windows", or "Perangkat tidak dikenal" when the API could not tell. */
export function deviceLabel(t: TFunction<'iam'>, device: SessionDevice): string {
  return device.label ?? t('sessions.unknownDevice')
}

/** "IP 203.0.113.7 · Aktif 5 menit yang lalu", with the exact time for the title attribute. */
export function sessionDescription(
  t: TFunction<'iam'>,
  session: { ip: string | null; lastSeenAt: string },
  language: string,
): string {
  const ip = session.ip ? t('sessions.ip', { ip: session.ip }) : t('sessions.noIp')
  return `${ip} · ${t('sessions.lastSeen', { time: relativeTime(session.lastSeenAt, language) })}`
}

/** "Masuk 2 Des 2026, 08.30". */
export function signedInAt(t: TFunction<'iam'>, createdAt: string, language: string): string {
  return t('sessions.signedIn', { time: formatDateTime(createdAt, language) })
}
