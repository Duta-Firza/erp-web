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
}

export const appRoutes: readonly AppRoute[] = [
  { name: 'login', path: '/login', heading: 'Masuk', signedOut: true, noShell: true },
  { name: 'home', path: '/', heading: 'Beranda' },
  { name: 'attendance', path: '/attendance', heading: 'Absensi' },
  { name: 'requests', path: '/requests', heading: 'Pengajuan' },
  { name: 'approvals', path: '/approvals', heading: 'Persetujuan' },
  { name: 'more', path: '/more', heading: 'Lainnya' },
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
  { name: 'group-settings', path: '/group/settings', heading: 'Pengaturan grup' },
  // Development showcase; enabled in the e2e build (VITE_ENABLE_SHOWCASE=true).
  { name: 'dev-components', path: '/dev/components', heading: 'Galeri komponen' },
  { name: 'not-found', path: '/this-page-does-not-exist', heading: 'Halaman tidak ditemukan' },
]
