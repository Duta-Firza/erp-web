import type { AttendancePolicy, UpdateAttendancePolicyRequest } from '../../src/api/generated/model'
import { policyFixture } from '../../src/test/fixtures/attendance'
import type { MockApi } from './api'
import { fieldProblem } from './mock-work-locations'

/** The attendance policy of each company (ATT-03), the defaults until one is saved. */
export function registerAttendancePolicy(api: MockApi): void {
  const policyOf = (companyId: string) => api.attendancePolicies.get(companyId) ?? policyFixture()

  api.on('GET', '/api/v1/attendance-policy', (request) =>
    api.requireTenant(request, 'attendance.policy.read', (companyId) => ({
      json: policyOf(companyId) satisfies AttendancePolicy,
    })),
  )
  api.on('PATCH', '/api/v1/attendance-policy', (request) =>
    api.requireTenant(request, 'attendance.policy.update', (companyId) => {
      const { locationMode, flaggedArrangements, ...changes } =
        request.body as UpdateAttendancePolicyRequest
      if (locationMode === 'enforce') {
        return fieldProblem('LOCATION_MODE_NOT_AVAILABLE', 'locationMode')
      }
      const updated: AttendancePolicy = {
        ...policyOf(companyId),
        ...changes,
        ...(locationMode && { locationMode }),
        ...(flaggedArrangements && { flaggedArrangements: [...new Set(flaggedArrangements)] }),
        updatedAt: new Date().toISOString(),
      }
      api.attendancePolicies.set(companyId, updated)
      return { json: updated satisfies AttendancePolicy }
    }),
  )
}
