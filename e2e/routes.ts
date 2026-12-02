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
}

export const appRoutes: readonly AppRoute[] = [
  { name: 'home', path: '/', heading: 'Beranda' },
  { name: 'attendance', path: '/attendance', heading: 'Absensi' },
  { name: 'requests', path: '/requests', heading: 'Pengajuan' },
  { name: 'approvals', path: '/approvals', heading: 'Persetujuan' },
  { name: 'more', path: '/more', heading: 'Lainnya' },
  // Development showcase; enabled in the e2e build (VITE_ENABLE_SHOWCASE=true).
  { name: 'dev-components', path: '/dev/components', heading: 'Galeri komponen' },
  { name: 'not-found', path: '/this-page-does-not-exist', heading: 'Halaman tidak ditemukan' },
]
