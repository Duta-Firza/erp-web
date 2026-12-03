/*
 * Attendance (ATT-03, ATT-04) for the MSW handlers and the Playwright API mock. Relative imports
 * only.
 */
import type { AttendancePolicy } from '../../api/generated/model'

/** The policy defaults of ATT-03, as a company without its own row gets them. */
export function policyFixture(): AttendancePolicy {
  return {
    requireLocation: true,
    locationMode: 'flag',
    flaggedArrangements: ['office'],
    noteRequiredWhenFlagged: false,
    accuracyThresholdM: 100,
    clockInEarlyMinutes: 120,
    maxShiftHours: 16,
    allowOffline: true,
    offlineMaxAgeHours: 72,
    locationRetentionDays: 365,
    updatedAt: null,
  }
}
