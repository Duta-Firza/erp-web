import { CircleIcon } from 'lucide-react'
import { describe, expect, it } from 'vitest'
import { buildMenuIndex, type MenuEntry, searchMenu } from './menu-search'

function entry(key: string, label: string, keywords = ''): MenuEntry {
  return { key, label, keywords, icon: CircleIcon, target: { to: '/' } }
}

const index = buildMenuIndex([
  entry('attendance', 'Absensi', 'Attendance absen presensi kehadiran clock in out'),
  entry('leave', 'Cuti', 'Leave izin libur sakit time off'),
  entry('holidays', 'Hari libur', 'Holidays tanggal merah cuti bersama'),
  entry('leaveSettings', 'Pengaturan cuti', 'Leave settings jenis cuti Pengaturan perusahaan'),
  entry('companySettings', 'Pengaturan', 'Settings zona waktu Pengaturan perusahaan'),
])

const keys = (query: string, limit?: number) => searchMenu(index, query, limit).map((e) => e.key)

describe('searchMenu', () => {
  it('ignores case and accents, and matches word prefixes', () => {
    expect(keys('ABS')).toEqual(['attendance'])
    expect(keys('absénsi')).toEqual(['attendance'])
    expect(keys('peng cu')).toEqual(['leaveSettings'])
  })

  it('finds synonyms and the other language', () => {
    expect(keys('izin')).toEqual(['leave'])
    expect(keys('absen')).toEqual(['attendance'])
    expect(keys('leave')).toEqual(['leave', 'leaveSettings'])
    expect(keys('time off')).toEqual(['leave'])
  })

  it('ranks a label match above a keyword match, then keeps the menu order', () => {
    // "Cuti" and "Pengaturan cuti" have it in the label; "Hari libur" only in its keywords.
    expect(keys('cuti')).toEqual(['leave', 'leaveSettings', 'holidays'])
    expect(keys('pengaturan')).toEqual(['leaveSettings', 'companySettings'])
  })

  it('needs every word to match, and keeps to the limit', () => {
    expect(keys('cuti zzz')).toEqual([])
    expect(keys('cuti', 1)).toEqual(['leave'])
    expect(keys('   ')).toEqual([])
  })
})
