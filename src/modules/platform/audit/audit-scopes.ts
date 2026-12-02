import {
  getAuditLog,
  getGetAuditLogQueryKey,
  getListAuditLogsQueryKey,
  listAuditLogs,
} from '@/api/generated/endpoints/company/company'
import {
  getGetGroupAuditLogQueryKey,
  getGroupAuditLog,
  getListGroupAuditLogsQueryKey,
  listGroupAuditLogs,
} from '@/api/generated/endpoints/group/group'
import type { AuditScope } from './audit-log-page'

/** The active company's audit log (tenant endpoints, `X-Company-Id`). */
export const companyAuditScope: AuditScope = {
  kind: 'company',
  listKey: ({ companyId: _companyId, ...params }) => getListAuditLogsQueryKey(params),
  list: ({ companyId: _companyId, ...params }, signal) => listAuditLogs(params, { signal }),
  entry: {
    key: (id) => getGetAuditLogQueryKey(id),
    fetch: (id, signal) => getAuditLog(id, { signal }),
  },
}

/** The group audit log: every company and the group-level entries. */
export const groupAuditScope: AuditScope = {
  kind: 'group',
  listKey: (params) => getListGroupAuditLogsQueryKey(params),
  list: (params, signal) => listGroupAuditLogs(params, { signal }),
  entry: {
    key: (id) => getGetGroupAuditLogQueryKey(id),
    fetch: (id, signal) => getGroupAuditLog(id, { signal }),
  },
}
