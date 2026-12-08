import type { TFunction } from 'i18next'
import { resources } from '@/i18n/resources'

const queueNames = resources.id.platform.system.queues.names
const jobNames = resources.id.platform.system.jobs.names

/**
 * A queue's translated label ("Cuti" for `leave`), or its raw name when it is not known yet. The
 * page shows the technical name under the label (OPS-04).
 */
export function queueLabel(t: TFunction<'platform'>, name: string): string {
  if (!Object.hasOwn(queueNames, name)) return name
  // Checked above against the bundled strings; typed keys cannot express "one of these names".
  return t(`system.queues.names.${name}` as never)
}

/**
 * A scheduled job's translated label ("Akrual cuti" for `leave.accrual.tick`), with the timezone of
 * per-zone jobs (`people.employments.close:Asia/Jakarta`), or the raw ID when it is not known yet.
 */
export function jobLabel(t: TFunction<'platform'>, id: string): string {
  const [base = id, zone] = id.split(':')
  const key = base.replaceAll('.', '_')
  if (!Object.hasOwn(jobNames, key)) return id
  // Checked above against the bundled strings; typed keys cannot express "one of these names".
  const name: string = t(`system.jobs.names.${key}` as never)
  return zone ? `${name} · ${zone}` : name
}
