import { renderHook } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { ApiProblem } from '@/api/problem'
import { problem } from '@/test/fixtures'
import { missingColumnsOf, useImportMessages } from './import-messages'

describe('import messages', () => {
  const { result } = renderHook(() => useImportMessages())

  it('translates a row error with its column', () => {
    expect(result.current.rowError({ field: 'email', code: 'invalid_email' })).toBe(
      'Email: alamat email tidak valid.',
    )
    expect(result.current.rowError({ field: 'kode_departemen', code: 'department_archived' })).toBe(
      'Kode departemen: departemen sudah diarsipkan.',
    )
  })

  it('lists the missing columns of a failed file', () => {
    const failed = {
      errorCode: 'IMPORT_MISSING_COLUMNS' as const,
      errorDetail: { missingColumns: ['nomor_pegawai', 'nonsense', 'tanggal_bergabung'] },
    }
    expect(missingColumnsOf(failed)).toEqual(['nomor_pegawai', 'tanggal_bergabung'])
    expect(result.current.fileError(failed)).toBe(
      'Kolom wajib tidak ditemukan: nomor_pegawai, tanggal_bergabung. Gunakan templat, lalu unggah lagi.',
    )
    expect(
      result.current.fileError({ errorCode: 'IMPORT_TOO_MANY_ROWS', errorDetail: null }),
    ).toMatch(/lebih dari 1.000 baris/)
  })

  it('explains another running import', () => {
    expect(result.current.startError(new ApiProblem(problem(409, 'IMPORT_IN_PROGRESS')))).toMatch(
      /Masih ada impor yang berjalan/,
    )
  })
})
