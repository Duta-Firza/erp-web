/*
 * Leave (LEV-01 to LEV-08) for the unit tests and the e2e mock, typed with the generated models.
 * Relative imports only: the e2e project has no `@/` alias.
 */
import type {
  LeavePolicy,
  LeaveSettings,
  LeaveType,
  LeaveTypeTemplateList,
} from '../../api/generated/model'

export const leaveTypeIds = {
  annual: '01938000-0000-7000-8000-00000000d001',
  sick: '01938000-0000-7000-8000-00000000d002',
  marriage: '01938000-0000-7000-8000-00000000d003',
  pilgrimage: '01938000-0000-7000-8000-00000000d004',
} as const

const basePolicy: LeavePolicy = {
  counting: 'working_days',
  tracksBalance: false,
  accrualMethod: 'none',
  entitlementDays: null,
  eligibilityMonths: 0,
  milestoneYears: null,
  firstYearProration: true,
  carryOverMaxDays: 0,
  carryOverExpiryMonths: null,
  negativeLimitDays: 0,
  allowHalfDay: false,
  minNoticeDays: 0,
  maxBackdateDays: 0,
  maxDaysPerRequest: null,
  periodLimitDays: null,
  periodLimitUnit: null,
  attachmentMode: 'optional',
  attachmentRequiredFromDays: null,
  eligibleEmploymentTypes: ['permanent', 'contract', 'probation', 'intern', 'freelance'],
  eligibleGender: 'any',
  selfService: true,
}

function leaveType(
  value: Omit<LeaveType, 'policy' | 'reviewedAt' | 'updatedAt' | 'archived'> & {
    policy: Partial<LeavePolicy>
    archived?: boolean
  },
): LeaveType {
  return {
    ...value,
    archived: value.archived ?? false,
    reviewedAt: value.reviewed ? '2026-12-02T03:00:00Z' : null,
    updatedAt: '2026-12-02T03:00:00Z',
    policy: { ...basePolicy, ...value.policy },
  }
}

/** DF's seeded types (a few): annual leave verified, sick leave and marriage not yet. */
export function leaveTypeFixtures(): LeaveType[] {
  return [
    leaveType({
      id: leaveTypeIds.annual,
      code: 'ANNUAL',
      name: 'Cuti tahunan',
      category: 'annual',
      color: 'blue',
      paid: true,
      description: 'Sesuai UU 27/2026 Pasal 118: 12 hari kerja setahun setelah 12 bulan bekerja.',
      templateCode: 'ANNUAL',
      reviewed: true,
      sortOrder: 1,
      ruleLine: '12 hari/tahun · setelah 12 bulan · sisa maks. 6 hari',
      pendingRequestCount: 2,
      balanceHolderCount: 12,
      policy: {
        tracksBalance: true,
        accrualMethod: 'upfront',
        entitlementDays: 12,
        eligibilityMonths: 12,
        carryOverMaxDays: 6,
        carryOverExpiryMonths: 6,
        allowHalfDay: true,
        minNoticeDays: 3,
        attachmentMode: 'none',
        eligibleEmploymentTypes: ['permanent', 'contract', 'probation'],
      },
    }),
    leaveType({
      id: leaveTypeIds.sick,
      code: 'SICK',
      name: 'Sakit',
      category: 'sick',
      color: 'red',
      paid: true,
      description: 'Surat dokter diperlukan untuk sakit 2 hari atau lebih.',
      templateCode: 'SICK',
      reviewed: false,
      sortOrder: 1,
      ruleLine: 'Lampiran wajib mulai 2 hari · boleh mundur 14 hari',
      pendingRequestCount: 0,
      balanceHolderCount: 0,
      policy: { allowHalfDay: true, maxBackdateDays: 14, attachmentRequiredFromDays: 2 },
    }),
    leaveType({
      id: leaveTypeIds.marriage,
      code: 'MARRIAGE',
      name: 'Menikah',
      category: 'special',
      color: 'purple',
      paid: true,
      description: 'Sesuai UU 27/2026 Pasal 149: menikah, dibayar 3 hari.',
      templateCode: 'MARRIAGE',
      reviewed: false,
      sortOrder: 1,
      ruleLine: 'Maks. 3 hari · pemberitahuan 7 hari',
      pendingRequestCount: 0,
      balanceHolderCount: 0,
      policy: { maxDaysPerRequest: 3, minNoticeDays: 7 },
    }),
  ]
}

/** An archived type, shown with "Tampilkan yang diarsipkan". */
export function archivedPilgrimage(): LeaveType {
  return leaveType({
    id: leaveTypeIds.pilgrimage,
    code: 'PILGRIMAGE',
    name: 'Ibadah haji',
    category: 'religious',
    color: 'green',
    paid: true,
    description: null,
    templateCode: 'PILGRIMAGE',
    reviewed: false,
    sortOrder: 1,
    archived: true,
    ruleLine: 'Maks. 50 hari · sekali selama masa kerja',
    pendingRequestCount: 0,
    balanceHolderCount: 0,
    policy: { counting: 'calendar_days', maxDaysPerRequest: 50, minNoticeDays: 30 },
  })
}

export function leaveSettingsFixture(): LeaveSettings {
  return {
    leaveYearBasis: 'calendar',
    leaveStartDate: '2026-12-01',
    expiryWarningDays: 30,
    cancellationWindowDays: 30,
    basisLocked: false,
    startDateLocked: false,
    updatedAt: '2026-12-01T03:00:00Z',
  }
}

export function leaveTemplateFixtures(): LeaveTypeTemplateList {
  return [
    {
      templateCode: 'PILGRIMAGE',
      name: 'Ibadah haji',
      category: 'religious',
      summary: 'Maks. 50 hari · sekali selama masa kerja',
      legalBasis: 'UU 27/2026 Pasal 119, 149(2)(e)',
      archivedTypeId: leaveTypeIds.pilgrimage,
    },
    {
      templateCode: 'STATE_DUTY',
      name: 'Kewajiban terhadap negara',
      category: 'other',
      summary: 'Lampiran wajib · boleh mundur 7 hari',
      legalBasis: 'UU 27/2026 Pasal 149(2)(d)',
      archivedTypeId: null,
    },
  ]
}
