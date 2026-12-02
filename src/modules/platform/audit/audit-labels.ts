import type { TFunction } from 'i18next'
import {
  ActivityIcon,
  ArchiveIcon,
  ArchiveRestoreIcon,
  DoorOpenIcon,
  EraserIcon,
  KeyRoundIcon,
  LockIcon,
  LogInIcon,
  LogOutIcon,
  type LucideIcon,
  PencilIcon,
  PlusIcon,
  RefreshCwIcon,
  ShieldAlertIcon,
  Trash2Icon,
} from 'lucide-react'
import type { AuditLogEntry } from '@/api/generated/model'
import type { Status } from '@/components/status-badge'
import { resources } from '@/i18n/resources'

/*
 * Labels for audit entries (PLT-01): entity types and actions are i18n keys
 * (`audit.entity.company`, `audit.action.archive`); unknown values fall back to the raw value, so a
 * new entity type or action shows up before it has a translation.
 */

type AuditTexts = (typeof resources)['id']['platform']['audit']
type LabelGroup = 'entity' | 'entityLabel' | 'verb' | 'action' | 'field'

function known<G extends LabelGroup>(
  group: G,
  value: string,
): value is keyof AuditTexts[G] & string {
  return Object.hasOwn(resources.id.platform.audit[group], value)
}

/** `audit.<group>.<value>` in the platform namespace, or the raw value. */
export function auditLabel(t: TFunction<'platform'>, group: LabelGroup, value: string): string {
  if (!known(group, value)) return value
  // The key is built at runtime and checked above against the bundled resources; i18next's typed
  // keys cannot express "one of the keys of this group", hence the cast.
  return t(`audit.${group}.${value}` as never)
}

/** The entity types and actions the API records today, for the filters. */
export const auditEntityTypes = Object.keys(resources.id.platform.audit.entityLabel)
export const auditActions = Object.keys(resources.id.platform.audit.action)

const actionIcons: Record<string, LucideIcon> = {
  create: PlusIcon,
  update: PencilIcon,
  delete: Trash2Icon,
  archive: ArchiveIcon,
  unarchive: ArchiveRestoreIcon,
  login: LogInIcon,
  logout: LogOutIcon,
  login_failed: ShieldAlertIcon,
  login_locked: LockIcon,
  access: DoorOpenIcon,
  password_reset: KeyRoundIcon,
  sync: RefreshCwIcon,
  purge: EraserIcon,
}

const actionStatuses: Record<string, Status> = {
  create: 'success',
  unarchive: 'success',
  update: 'info',
  sync: 'info',
  delete: 'danger',
  archive: 'warning',
  login_failed: 'warning',
  login_locked: 'danger',
}

export function auditActionIcon(action: string): LucideIcon {
  return actionIcons[action] ?? ActivityIcon
}

export function auditActionStatus(action: string): Status {
  return actionStatuses[action] ?? 'neutral'
}

/** Who did it: the user's current name, or "Sistem" / "CLI". */
export function auditActorName(t: TFunction<'platform'>, entry: AuditLogEntry): string {
  if (entry.actor) return entry.actor.fullName
  return entry.actorType === 'cli' ? t('audit.actorCli') : t('audit.actorSystem')
}

/** "Admin Grup mengubah perusahaan". */
export function auditSummary(t: TFunction<'platform'>, entry: AuditLogEntry): string {
  return t('audit.summary', {
    actor: auditActorName(t, entry),
    action: auditLabel(t, 'verb', entry.action),
    entity: auditLabel(t, 'entity', entry.entityType),
  })
}
