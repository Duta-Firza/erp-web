import type { HelpArticleId } from './types'

/**
 * The guide behind each page's "?" (OPS-06): pages pass `help={pageHelp.<page>}` to PageHeader.
 * Types keep every ID valid; the content test checks the map too.
 */
export const pageHelp = {
  home: 'getting-started',
  myAttendance: 'my-attendance',
  teamAttendance: 'team-attendance',
  attendanceReports: 'admin-attendance',
  attendanceCorrection: 'attendance-correction',
  leave: 'leave-balance',
  teamLeave: 'team-leave',
  manageLeave: 'admin-leave',
  leaveRequest: 'leave-request',
  requests: 'leave-request',
  approvals: 'approvals-inbox',
  notifications: 'notifications',
  notificationSettings: 'notifications',
  account: 'account-profile',
  password: 'password',
  security: 'two-factor',
  sessions: 'sessions',
  people: 'admin-employees',
  peopleImport: 'admin-employees',
  workLocations: 'admin-organization',
  departments: 'admin-organization',
  positions: 'admin-organization',
  schedules: 'admin-schedules',
  holidays: 'admin-schedules',
  attendancePolicy: 'admin-schedules',
  approvalFlows: 'admin-approval-flows',
  leaveSettings: 'admin-leave',
  companyAccess: 'admin-access',
  companyAudit: 'admin-access',
  groupCompanies: 'group-companies',
  groupUsers: 'group-users',
  groupHolidays: 'group-holidays',
  groupOperations: 'group-operations',
  feedback: 'feedback',
} as const satisfies Record<string, HelpArticleId>
