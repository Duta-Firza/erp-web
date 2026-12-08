import approvals from './locales/en/approvals.json'
import attendance from './locales/en/attendance.json'
import common from './locales/en/common.json'
import iam from './locales/en/iam.json'
import leave from './locales/en/leave.json'
import org from './locales/en/org.json'
import people from './locales/en/people.json'
import platform from './locales/en/platform.json'
import type { CoreNamespace } from './resources'

/** The core namespaces in English: one chunk, loaded when English is first needed (OPS-07). */
export const coreEn: Record<CoreNamespace, object> = {
  approvals,
  attendance,
  common,
  iam,
  leave,
  org,
  people,
  platform,
}
