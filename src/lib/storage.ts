/**
 * localStorage access that never throws. Storage can be unavailable (private mode, blocked site
 * data); preferences then simply apply to the current session only.
 */
export function readStorage(key: string): string | null {
  try {
    return window.localStorage.getItem(key)
  } catch {
    return null
  }
}

export function writeStorage(key: string, value: string): void {
  try {
    window.localStorage.setItem(key, value)
  } catch {
    // Ignored on purpose, see above.
  }
}

/** Keys of every preference the app stores in the browser. */
export const storageKeys = {
  language: 'erp.language',
  theme: 'erp.theme',
  sidebarCollapsed: 'erp.sidebar.collapsed',
  /** Code (lower case) of the company last opened on this device, for `/` (ORG-03). */
  lastCompany: 'erp.company.last',
  /** "Kalender" or "Daftar" in My attendance (ATT-08). */
  attendanceView: 'erp.attendance.view',
  /** The last known server time minus device time, for offline clock events (ATT-06). */
  clockOffset: 'erp.attendance.clock-offset',
} as const
