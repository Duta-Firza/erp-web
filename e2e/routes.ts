import { employeeIds } from '../src/test/fixtures/employees'
import { feedbackIds } from '../src/test/fixtures/feedback'
import { leaveTypeIds } from '../src/test/fixtures/leave'
import { dewiOnLeave, sitiHalfDay } from '../src/test/fixtures/leave-mine'
import { systemStatusFixture } from '../src/test/fixtures/system-status'
import type { MockApi } from './support/api'
import { DEWI_CORRECTION_ID, recentWorkday, seedDewiCorrection } from './support/mock-corrections'
import { jakartaToday } from './support/mock-days'

/**
 * Every route of the app, checked by the responsive and accessibility specs at all three widths.
 * Add each new route here when you create it.
 */
export interface AppRoute {
  /** Used in test titles and screenshot file names. */
  name: string
  path: string
  /** The page's h1, in Indonesian (the default language). */
  heading: string
  /** Opened without a session (for example the login page). Defaults to signed in. */
  signedOut?: boolean
  /** Rendered without the app shell, so there is no primary navigation. */
  noShell?: boolean
  /** Signed in as this mock account (email) instead of the Group Super Admin. */
  persona?: string
  /** Prepares the mock data the page needs (for example a correction to open). */
  setup?: (api: MockApi) => void
}

/** Last month in Jakarta (`YYYY-MM`): its days are all in the past, so the e2e data is stable. */
function lastMonth(): string {
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta' }).format(new Date())
  const [year, month] = today.split('-').map(Number)
  return new Date(Date.UTC(year ?? 2000, (month ?? 1) - 2, 1)).toISOString().slice(0, 7)
}

export const appRoutes: readonly AppRoute[] = [
  { name: 'login', path: '/login', heading: 'Masuk', signedOut: true, noShell: true },
  {
    name: 'forgot-password',
    path: '/forgot-password',
    heading: 'Lupa kata sandi',
    signedOut: true,
    noShell: true,
  },
  {
    name: 'reset-password',
    path: '/reset-password#token=e2e-reset-token',
    heading: 'Atur ulang kata sandi',
    signedOut: true,
    noShell: true,
  },
  {
    name: 'activate',
    path: '/activate#token=e2e-activation-token',
    heading: 'Aktifkan akun',
    signedOut: true,
    noShell: true,
  },
  {
    name: 'reset-password-no-token',
    path: '/reset-password',
    heading: 'Atur ulang kata sandi',
    signedOut: true,
    noShell: true,
  },
  // OPS-05: public, read with or without a session.
  {
    name: 'privacy',
    path: '/privacy',
    heading: 'Kebijakan privasi',
    signedOut: true,
    noShell: true,
  },
  // OPS-05: the forced 2FA setup, for an admin whose session has not passed 2FA.
  {
    name: 'two-factor-setup',
    path: '/two-factor-setup',
    heading: 'Amankan akunmu dengan verifikasi dua langkah',
    noShell: true,
    setup: (api) => {
      if (api.me)
        api.me = { ...api.me, mfa: { enabled: false, required: true, setupRequired: true } }
    },
  },
  // The default persona (Group Super Admin) has several companies: `/` is the company picker.
  { name: 'company-picker', path: '/', heading: 'Pilih perusahaan' },
  { name: 'home', path: '/df', heading: 'Beranda' },
  // An employee of DF sees the Today card with the clock button (ATT-04).
  { name: 'home-employee', path: '/df', heading: 'Beranda', persona: 'dewi@example.test' },
  { name: 'attendance', path: '/df/attendance', heading: 'Absensi' },
  {
    name: 'attendance-employee',
    path: '/df/attendance',
    heading: 'Absensi',
    persona: 'dewi@example.test',
  },
  {
    name: 'attendance-team',
    path: '/df/attendance/team?scope=all',
    heading: 'Absensi',
    persona: 'andi@example.test',
  },
  {
    name: 'attendance-team-company',
    path: '/df/attendance/team?scope=company',
    heading: 'Absensi',
  },
  {
    name: 'attendance-team-member',
    path: '/df/attendance/team/01938000-0000-7000-8000-0000000040a3',
    heading: 'Absensi',
    persona: 'andi@example.test',
  },
  { name: 'attendance-reports', path: '/df/attendance/reports', heading: 'Absensi' },
  {
    name: 'attendance-reports-daily',
    path: '/df/attendance/reports?view=daily',
    heading: 'Absensi',
  },
  {
    name: 'attendance-reports-events',
    path: '/df/attendance/reports?view=events',
    heading: 'Absensi',
  },
  {
    name: 'attendance-last-month',
    path: `/df/attendance?month=${lastMonth()}`,
    heading: 'Absensi',
    persona: 'dewi@example.test',
  },
  { name: 'requests', path: '/df/requests', heading: 'Pengajuan' },
  {
    name: 'requests-employee',
    path: '/df/requests',
    heading: 'Pengajuan',
    persona: 'dewi@example.test',
  },
  {
    name: 'attendance-corrections',
    path: '/df/attendance/corrections',
    heading: 'Absensi',
    persona: 'siti@example.test',
    setup: (api) => void seedDewiCorrection(api),
  },
  {
    name: 'attendance-correction-new',
    path: '/df/attendance/corrections/new',
    heading: 'Ajukan koreksi',
    persona: 'dewi@example.test',
  },
  {
    name: 'attendance-correction-new-day',
    path: `/df/attendance/corrections/new?date=${recentWorkday()}`,
    heading: 'Ajukan koreksi',
    persona: 'dewi@example.test',
  },
  {
    name: 'attendance-correction-hr',
    path: `/df/attendance/corrections/new?employeeId=${employeeIds.dewi}&date=${recentWorkday()}`,
    heading: 'Koreksi absensi',
    persona: 'siti@example.test',
  },
  {
    name: 'attendance-correction',
    path: `/df/attendance/corrections/${DEWI_CORRECTION_ID}`,
    heading: 'Koreksi absensi',
    persona: 'dewi@example.test',
    setup: (api) => void seedDewiCorrection(api),
  },
  { name: 'leave', path: '/df/leave', heading: 'Cuti', persona: 'dewi@example.test' },
  {
    name: 'leave-balance',
    path: `/df/leave/balances/${leaveTypeIds.annual}`,
    heading: 'Cuti tahunan',
    persona: 'dewi@example.test',
  },
  {
    name: 'leave-no-employment',
    path: '/df18/leave',
    heading: 'Cuti',
    persona: 'siti@example.test',
  },
  {
    name: 'leave-team',
    path: '/df/leave/team',
    heading: 'Cuti',
    persona: 'andi@example.test',
    setup: (api) => {
      api.calendarLeaves = [sitiHalfDay(jakartaToday())]
    },
  },
  {
    name: 'leave-team-month',
    path: '/df/leave/team?view=month&scope=all',
    heading: 'Cuti',
    persona: 'andi@example.test',
    setup: (api) => {
      api.calendarLeaves = [sitiHalfDay(jakartaToday()), dewiOnLeave(jakartaToday())]
    },
  },
  { name: 'leave-manage', path: '/df/leave/manage', heading: 'Cuti', persona: 'siti@example.test' },
  {
    name: 'leave-manage-ledger',
    path: '/df/leave/manage?view=ledger',
    heading: 'Cuti',
    persona: 'siti@example.test',
  },
  {
    name: 'leave-manage-employee',
    path: `/df/leave/manage/employees/${employeeIds.dewi}`,
    heading: 'Dewi Lestari',
    persona: 'siti@example.test',
  },
  {
    name: 'leave-bulk-grant',
    path: '/df/leave/manage/bulk-grant',
    heading: 'Beri hak cuti massal',
    persona: 'siti@example.test',
  },
  {
    name: 'leave-opening-import',
    path: '/df/leave/manage/opening-import',
    heading: 'Impor saldo awal',
    persona: 'siti@example.test',
  },
  {
    name: 'leave-record',
    path: '/df/leave/manage/record',
    heading: 'Catat cuti pegawai',
    persona: 'siti@example.test',
  },
  {
    name: 'leave-request-new',
    path: '/df/leave/requests/new',
    heading: 'Ajukan cuti',
    persona: 'dewi@example.test',
  },
  {
    name: 'leave-request',
    path: '/df/leave/requests/01938000-0000-7000-8000-00000000b201',
    heading: 'Cuti tahunan',
    persona: 'dewi@example.test',
  },
  { name: 'approvals', path: '/df/approvals', heading: 'Persetujuan' },
  {
    name: 'approvals-approver',
    path: '/df/approvals',
    heading: 'Persetujuan',
    persona: 'siti@example.test',
  },
  {
    name: 'approvals-panel',
    path: '/df/approvals?instance=01938000-0000-7000-8000-00000000a001',
    heading: 'Persetujuan',
    persona: 'siti@example.test',
  },
  {
    name: 'approvals-history',
    path: '/df/approvals/history',
    heading: 'Persetujuan',
    persona: 'siti@example.test',
  },
  { name: 'approvals-all', path: '/df/approvals/all', heading: 'Persetujuan' },
  {
    name: 'approval-detail',
    path: '/df/approvals/01938000-0000-7000-8000-00000000a001',
    heading: 'Cuti tahunan',
  },
  {
    name: 'approval-detail-approver',
    path: '/df/approvals/01938000-0000-7000-8000-00000000a001',
    heading: 'Cuti tahunan',
    persona: 'siti@example.test',
  },
  { name: 'more', path: '/df/more', heading: 'Lainnya' },
  { name: 'account', path: '/account', heading: 'Akun saya' },
  { name: 'change-password', path: '/account/password', heading: 'Ubah kata sandi' },
  // OPS-05: 2FA on (the Group Super Admin), and the voluntary setup of an employee without it.
  { name: 'account-security', path: '/account/security', heading: 'Keamanan' },
  {
    name: 'account-security-setup',
    path: '/account/security/setup',
    heading: 'Aktifkan verifikasi dua langkah',
    persona: 'dewi@example.test',
  },
  { name: 'my-sessions', path: '/account/sessions', heading: 'Perangkat & sesi' },
  { name: 'my-companies', path: '/account/companies', heading: 'Perusahaan saya' },
  {
    name: 'notification-settings',
    path: '/account/notifications',
    heading: 'Pengaturan notifikasi',
  },
  { name: 'notifications', path: '/notifications', heading: 'Notifikasi' },
  // Bantuan (OPS-06): outside any company.
  { name: 'help', path: '/help', heading: 'Bantuan' },
  { name: 'help-employee', path: '/help', heading: 'Bantuan', persona: 'dewi@example.test' },
  { name: 'help-search', path: '/help?q=absen', heading: 'Bantuan' },
  { name: 'help-search-empty', path: '/help?q=zzzz', heading: 'Bantuan' },
  { name: 'help-article', path: '/help/clock-in-out', heading: 'Absen masuk dan pulang' },
  { name: 'help-install', path: '/help/install-app', heading: 'Pasang aplikasi BILO' },
  { name: 'help-not-found', path: '/help/no-such-article', heading: 'Artikel tidak ditemukan' },
  {
    name: 'help-my-feedback',
    path: '/help/feedback',
    heading: 'Masukan saya',
    persona: 'dewi@example.test',
  },
  { name: 'help-my-feedback-empty', path: '/help/feedback', heading: 'Masukan saya' },
  {
    name: 'notifications-unread',
    path: '/notifications?filter=unread',
    heading: 'Notifikasi',
    persona: 'siti@example.test',
  },
  { name: 'my-employment', path: '/df18/more/employment', heading: 'Data kepegawaian saya' },
  { name: 'my-employment-none', path: '/df/more/employment', heading: 'Data kepegawaian saya' },
  { name: 'directory', path: '/df/directory', heading: 'Direktori' },
  {
    name: 'directory-panel',
    path: '/df/directory?employee=01938000-0000-7000-8000-0000000040a2',
    heading: 'Direktori',
  },
  {
    name: 'directory-profile',
    path: '/df/directory/01938000-0000-7000-8000-0000000040a2',
    heading: 'Siti Rahma',
  },
  { name: 'team', path: '/df/team', heading: 'Tim saya' },
  { name: 'people', path: '/df/people', heading: 'Pegawai' },
  { name: 'people-ended', path: '/df/people?status=ended', heading: 'Pegawai' },
  { name: 'people-not-invited', path: '/df/people?account=not_invited', heading: 'Pegawai' },
  { name: 'people-new', path: '/df/people/new', heading: 'Tambah pegawai' },
  { name: 'people-import', path: '/df/people/import', heading: 'Impor pegawai' },
  {
    name: 'employee',
    path: '/df/people/01938000-0000-7000-8000-0000000040a3',
    heading: 'Dewi Lestari',
  },
  {
    name: 'employee-positions',
    path: '/df/people/01938000-0000-7000-8000-0000000040a3?tab=positions',
    heading: 'Dewi Lestari',
  },
  {
    name: 'employee-schedule',
    path: '/df/people/01938000-0000-7000-8000-0000000040a3?tab=schedule',
    heading: 'Dewi Lestari',
  },
  {
    name: 'employee-edit',
    path: '/df/people/01938000-0000-7000-8000-0000000040a2/edit',
    heading: 'Ubah data Siti Rahma',
  },
  { name: 'my-company', path: '/df/settings/company', heading: 'Profil perusahaan' },
  { name: 'company-settings', path: '/df/settings/general', heading: 'Pengaturan perusahaan' },
  { name: 'work-locations', path: '/df/settings/locations', heading: 'Lokasi kerja' },
  { name: 'holidays', path: '/df/settings/holidays', heading: 'Hari libur' },
  { name: 'holidays-archived', path: '/df/settings/holidays?status=all', heading: 'Hari libur' },
  { name: 'schedules', path: '/df/settings/schedules', heading: 'Jadwal kerja' },
  {
    name: 'schedules-panel',
    path: '/df/settings/schedules?schedule=01938000-0000-7000-8000-0000000050a3',
    heading: 'Jadwal kerja',
  },
  {
    name: 'schedule',
    path: '/df/settings/schedules/01938000-0000-7000-8000-0000000050a2',
    heading: 'Fleksibel Kantor',
  },
  { name: 'attendance-policy', path: '/df/settings/attendance', heading: 'Kebijakan absensi' },
  { name: 'approval-flows', path: '/df/settings/approvals', heading: 'Alur persetujuan' },
  { name: 'leave-settings', path: '/df/settings/leave', heading: 'Pengaturan cuti' },
  {
    name: 'leave-type',
    path: '/df/settings/leave/01938000-0000-7000-8000-00000000d001',
    heading: 'Cuti tahunan',
  },
  { name: 'leave-type-new', path: '/df/settings/leave/new', heading: 'Jenis cuti baru' },
  {
    name: 'leave-reconciliation',
    path: '/df/leave/manage/reconciliation',
    heading: 'Rekonsiliasi saldo',
  },
  {
    name: 'leave-settings-general',
    path: '/df/settings/leave/general',
    heading: 'Pengaturan umum cuti',
  },
  {
    name: 'approval-flow',
    path: '/df/settings/approvals/attendance_correction',
    heading: 'Alur Koreksi absensi',
  },
  { name: 'departments', path: '/df/settings/departments', heading: 'Departemen' },
  {
    name: 'departments-archived',
    path: '/df/settings/departments?status=all',
    heading: 'Departemen',
  },
  { name: 'positions', path: '/df/settings/positions', heading: 'Jabatan dan level' },
  {
    name: 'job-levels',
    path: '/df/settings/positions?tab=levels&status=all',
    heading: 'Jabatan dan level',
  },
  {
    name: 'work-locations-archived',
    path: '/df18/settings/locations?status=all',
    heading: 'Lokasi kerja',
  },
  { name: 'company-access', path: '/df18/settings/access', heading: 'Akses perusahaan' },
  { name: 'company-audit', path: '/df18/settings/audit', heading: 'Log audit' },
  {
    name: 'company-audit-entry',
    path: '/df18/settings/audit?entry=01938000-0000-7000-8000-0000000a0003',
    heading: 'Log audit',
  },
  { name: 'company-not-found', path: '/xyz', heading: 'Perusahaan tidak ditemukan' },
  { name: 'group-companies', path: '/group/companies', heading: 'Perusahaan' },
  {
    name: 'group-company',
    path: '/group/companies/01938000-0000-7000-8000-0000000000d1',
    heading: 'Duta Firza',
  },
  {
    name: 'group-company-admins',
    path: '/group/companies/01938000-0000-7000-8000-0000000000d2?tab=admins',
    heading: 'Duta Firza 18',
  },
  { name: 'group-admins', path: '/group/admins', heading: 'Admin grup' },
  { name: 'group-users', path: '/group/users', heading: 'Pengguna' },
  {
    name: 'group-users-panel',
    path: '/group/users?user=01938000-0000-7000-8000-000000000004',
    heading: 'Pengguna',
  },
  {
    name: 'group-user',
    path: '/group/users/01938000-0000-7000-8000-000000000004',
    heading: 'Rina Wulandari',
  },
  { name: 'group-holidays', path: '/group/holidays', heading: 'Hari libur nasional' },
  { name: 'group-audit', path: '/group/audit', heading: 'Log audit grup' },
  { name: 'group-settings', path: '/group/settings', heading: 'Pengaturan grup' },
  // OPS-06: the feedback inbox and an item.
  { name: 'group-feedback', path: '/group/feedback', heading: 'Masukan' },
  {
    name: 'group-feedback-detail',
    path: `/group/feedback/${feedbackIds.dewiBug}`,
    heading: 'Detail masukan',
  },
  // OPS-04: "Status sistem", healthy and degraded.
  { name: 'group-system', path: '/group/system', heading: 'Status sistem' },
  {
    name: 'group-system-degraded',
    path: '/group/system',
    heading: 'Status sistem',
    setup: (api) => {
      api.systemStatus = systemStatusFixture('degraded')
    },
  },
  { name: 'group-more', path: '/group/more', heading: 'Lainnya' },
  // Development showcase; enabled in the e2e build (VITE_ENABLE_SHOWCASE=true).
  { name: 'dev-components', path: '/dev/components', heading: 'Galeri komponen' },
  // The brand guideline page (BRD-01), behind the same flag as the showcase.
  { name: 'dev-brand', path: '/dev/brand', heading: 'Panduan merek' },
  { name: 'not-found', path: '/this-page-does-not-exist', heading: 'Halaman tidak ditemukan' },
]
