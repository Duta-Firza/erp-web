import type {
  ConfirmEmployeeImportRequest,
  Employee,
  EmployeeImport,
  EmployeeImportList,
  EmployeeImportRow,
  EmployeeImportRowList,
  ImportColumn,
  ImportRowError,
  ImportRowValues,
  StartEmployeeImportRequest,
} from '../../src/api/generated/model'
import { type MockApi, problemResponse } from './api'
import { fieldProblem } from './mock-work-locations'

const COLUMNS: ImportColumn[] = [
  'email',
  'nama_lengkap',
  'telepon',
  'nomor_pegawai',
  'jenis_kepegawaian',
  'pengaturan_kerja',
  'kode_departemen',
  'kode_jabatan',
  'nomor_pegawai_atasan',
  'kode_lokasi',
  'tanggal_bergabung',
  'tanggal_akhir_kontrak',
]
const REQUIRED: ImportColumn[] = [
  'email',
  'nama_lengkap',
  'nomor_pegawai',
  'jenis_kepegawaian',
  'pengaturan_kerja',
  'tanggal_bergabung',
]

export interface MockImport {
  record: EmployeeImport
  rows: EmployeeImportRow[]
  companyId: string
  /** GETs left before a running import moves on (so the progress can be seen). */
  polls: number
}

let sequence = 0
const nextId = (kind: string) => {
  sequence += 1
  return `01938000-0000-7000-${kind}-${String(sequence).padStart(12, '0')}`
}

/** A small CSV reader for the mock (no quoted commas in the test files). */
function parseCsv(text: string): string[][] {
  return text
    .replace(/^﻿/, '')
    .split(/\r?\n/)
    .filter((line) => line.trim() !== '')
    .map((line) => line.split(',').map((cell) => cell.trim()))
}

function normalizeDate(value: string): string | null {
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) return value
  const match = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(value)
  return match ? `${match[3]}-${match[2]}-${match[1]}` : null
}

/**
 * The bulk employee import (PPL-04), checked the way the API does for the columns the UI tests
 * need: required values, emails, dates, duplicates in the file and people already active here.
 * Structure codes are not checked by the mock. A running import moves on after a couple of polls.
 */
export function registerImports(api: MockApi): void {
  const listOf = (companyId: string) =>
    [...api.imports.values()].filter((item) => item.companyId === companyId)
  const find = (companyId: string, id: string | undefined) => {
    const found = api.imports.get(id ?? '')
    return found && found.companyId === companyId ? found : undefined
  }
  const manage = 'people.employee.manage' as const

  const validate = (item: MockImport, text: string) => {
    const [header = [], ...lines] = parseCsv(text)
    const keys = header.map((cell) => cell.toLowerCase().replace(/[\s_]/g, ''))
    const indexOf = (column: ImportColumn) => keys.indexOf(column.replace(/_/g, ''))
    const missing = REQUIRED.filter((column) => indexOf(column) === -1)
    if (missing.length > 0) {
      Object.assign(item.record, {
        status: 'failed',
        errorCode: 'IMPORT_MISSING_COLUMNS',
        errorDetail: { missingColumns: missing },
      })
      return
    }
    if (lines.length === 0) {
      Object.assign(item.record, { status: 'failed', errorCode: 'IMPORT_EMPTY' })
      return
    }
    const active = (api.employees.get(item.companyId) ?? []).filter(
      (employee) => employee.status === 'active',
    )
    const seen = { email: new Set<string>(), no: new Set<string>() }
    item.rows = lines.map((cells, index) => {
      const raw = (column: ImportColumn) => {
        const at = indexOf(column)
        return at === -1 ? '' : (cells[at] ?? '')
      }
      const values = Object.fromEntries(
        COLUMNS.map((column) => [column, raw(column) || null]),
      ) as ImportRowValues
      const errors: ImportRowError[] = []
      for (const column of REQUIRED) {
        if (!raw(column)) errors.push({ field: column, code: 'required' })
      }
      const email = raw('email').toLowerCase()
      if (email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
        errors.push({ field: 'email', code: 'invalid_email' })
        values.email = null
      } else if (email) {
        if (seen.email.has(email)) errors.push({ field: 'email', code: 'duplicate_in_file' })
        if (active.some((employee) => employee.person.email === email)) {
          errors.push({ field: 'email', code: 'already_active' })
        }
        seen.email.add(email)
      }
      const no = raw('nomor_pegawai')
      if (no && seen.no.has(no)) errors.push({ field: 'nomor_pegawai', code: 'duplicate_in_file' })
      if (no && active.some((employee) => employee.employeeNo === no)) {
        errors.push({ field: 'nomor_pegawai', code: 'employee_no_taken' })
      }
      seen.no.add(no)
      for (const column of ['tanggal_bergabung', 'tanggal_akhir_kontrak'] as const) {
        if (!raw(column)) continue
        const day = normalizeDate(raw(column))
        if (day) values[column] = day
        else {
          errors.push({ field: column, code: 'invalid_date' })
          values[column] = null
        }
      }
      return {
        id: nextId('e000'),
        rowNo: index + 2,
        status: errors.length > 0 ? 'invalid' : 'valid',
        values,
        errors,
        linkedAccount: api.users.some((user) => user.email === email),
        employeeId: null,
      }
    })
    const valid = item.rows.filter((row) => row.status === 'valid')
    Object.assign(item.record, {
      status: 'validated',
      totalRows: item.rows.length,
      processedRows: item.rows.length,
      validRows: valid.length,
      invalidRows: item.rows.length - valid.length,
      linkedRows: item.rows.filter((row) => row.linkedAccount).length,
    })
  }

  const commit = (item: MockImport) => {
    const list = api.employees.get(item.companyId) ?? []
    const template = list[0]
    let created = 0
    for (const row of item.rows) {
      if (row.status !== 'valid' || !template) continue
      const employee: Employee = {
        ...structuredClone(template),
        id: nextId('e100'),
        employeeNo: row.values.nomor_pegawai ?? '',
        person: {
          id: nextId('e200'),
          email: row.values.email ?? '',
          fullName: row.values.nama_lengkap ?? '',
          phone: row.values.telepon ?? null,
          avatarUrl: null,
          accountStatus: 'active',
        },
        managerEmployeeId: null,
        manager: null,
        positions: [],
        accountStatus: 'not_invited',
        invitation: null,
        joinDate: row.values.tanggal_bergabung ?? '2026-12-01',
      }
      list.push(employee)
      row.status = 'created'
      row.employeeId = employee.id
      created += 1
    }
    api.employees.set(item.companyId, list)
    Object.assign(item.record, {
      status: 'completed',
      processedRows: item.record.validRows,
      createdRows: created,
      invitedRows: item.record.sendInvitations ? created : 0,
      completedAt: new Date().toISOString(),
    })
  }

  api.on('GET', '/api/v1/employee-imports', (request) =>
    api.requireTenant(request, manage, (companyId) => ({
      json: {
        data: listOf(companyId).map((item) => item.record),
        nextCursor: null,
      } satisfies EmployeeImportList,
    })),
  )
  api.on('POST', '/api/v1/employee-imports', (request) =>
    api.requireTenant(request, manage, (companyId) => {
      const { fileId } = request.body as StartEmployeeImportRequest
      const file = api.files.get(fileId)
      if (file?.purpose !== 'import' || file.companyId !== companyId) {
        return fieldProblem('FILE_NOT_FOUND', 'fileId')
      }
      const running = listOf(companyId).some(
        (item) => item.record.status === 'validating' || item.record.status === 'importing',
      )
      if (running) return problemResponse(409, 'IMPORT_IN_PROGRESS')
      for (const item of listOf(companyId)) {
        if (item.record.status === 'validated') item.record.status = 'cancelled'
      }
      const now = new Date().toISOString()
      const record: EmployeeImport = {
        id: nextId('e300'),
        fileId,
        format: file.mimeType === 'text/csv' ? 'csv' : 'xlsx',
        status: 'validating',
        errorCode: null,
        errorDetail: null,
        totalRows: 0,
        processedRows: 0,
        validRows: 0,
        invalidRows: 0,
        linkedRows: 0,
        createdRows: 0,
        skippedRows: 0,
        invitedRows: 0,
        sendInvitations: false,
        createdAt: now,
        createdBy: api.me?.user.id ?? null,
        confirmedAt: null,
        confirmedBy: null,
        completedAt: null,
      }
      const item: MockImport = { record, rows: [], companyId, polls: api.importPolls }
      api.imports.set(record.id, item)
      if (item.polls === 0) validate(item, file.body.toString('utf8'))
      else item.record.totalRows = parseCsv(file.body.toString('utf8')).length - 1
      api.importFiles.set(record.id, file.body.toString('utf8'))
      return { status: 201, json: record }
    }),
  )
  api.on('GET', '/api/v1/employee-imports/:id', (request) =>
    api.requireTenant(request, manage, (companyId) => {
      const item = find(companyId, request.params.id)
      if (!item) return problemResponse(404, 'NOT_FOUND')
      if (item.record.status === 'validating' || item.record.status === 'importing') {
        if (item.polls > 0) {
          item.polls -= 1
          item.record.processedRows = Math.ceil(item.record.totalRows / 2)
        } else if (item.record.status === 'validating') {
          validate(item, api.importFiles.get(item.record.id) ?? '')
        } else {
          commit(item)
        }
      }
      return { json: item.record }
    }),
  )
  api.on('GET', '/api/v1/employee-imports/:id/rows', (request) =>
    api.requireTenant(request, manage, (companyId) => {
      const item = find(companyId, request.params.id)
      if (!item) return problemResponse(404, 'NOT_FOUND')
      const status = request.url.searchParams.get('status')
      const data = item.rows.filter((row) => !status || row.status === status)
      return { json: { data, nextCursor: null } satisfies EmployeeImportRowList }
    }),
  )
  api.on('POST', '/api/v1/employee-imports/:id/confirm', (request) =>
    api.requireTenant(request, manage, (companyId) => {
      const item = find(companyId, request.params.id)
      if (!item) return problemResponse(404, 'NOT_FOUND')
      if (item.record.status !== 'validated') return problemResponse(409, 'IMPORT_NOT_VALIDATED')
      if (item.record.validRows === 0) return problemResponse(409, 'IMPORT_NO_VALID_ROWS')
      const { sendInvitations } = request.body as ConfirmEmployeeImportRequest
      Object.assign(item.record, {
        status: 'importing',
        processedRows: 0,
        sendInvitations,
        confirmedAt: new Date().toISOString(),
        confirmedBy: api.me?.user.id ?? null,
      })
      item.polls = api.importPolls
      if (item.polls === 0) commit(item)
      return { json: item.record }
    }),
  )
  api.on('POST', '/api/v1/employee-imports/:id/cancel', (request) =>
    api.requireTenant(request, manage, (companyId) => {
      const item = find(companyId, request.params.id)
      if (!item) return problemResponse(404, 'NOT_FOUND')
      if (item.record.status !== 'validating' && item.record.status !== 'validated') {
        return problemResponse(409, 'IMPORT_NOT_CANCELLABLE')
      }
      item.record.status = 'cancelled'
      return { json: item.record }
    }),
  )
  api.on('GET', '/api/v1/employee-imports/:id/error-report', (request) =>
    api.requireTenant(request, manage, (companyId) => {
      const item = find(companyId, request.params.id)
      if (!item) return problemResponse(404, 'NOT_FOUND')
      const lines = item.rows
        .filter((row) => row.status === 'invalid' || row.status === 'skipped')
        .map((row) =>
          [
            ...COLUMNS.map((column) => row.values[column] ?? ''),
            row.errors.map((error) => `${error.field}: ${error.code}`).join('; '),
          ].join(','),
        )
      return {
        status: 200,
        body: Buffer.from(`﻿${[...COLUMNS, 'kesalahan'].join(',')}\n${lines.join('\n')}\n`),
        headers: {
          'Content-Type': 'text/csv; charset=utf-8',
          'Content-Disposition': 'attachment; filename="laporan-kesalahan-impor.csv"',
        },
      }
    }),
  )
  // Registered last, so it wins over `/:id` (later handlers are tried first).
  api.on('GET', '/api/v1/employee-imports/template', (request) =>
    api.requireTenant(request, manage, () => {
      const format = request.url.searchParams.get('format') ?? 'xlsx'
      const header = `${COLUMNS.join(',')}\n`
      return {
        status: 200,
        body:
          format === 'csv'
            ? Buffer.from(`﻿${header}`, 'utf8')
            : Buffer.from([0x50, 0x4b, 0x03, 0x04, 0x14, 0x00]),
        headers: {
          'Content-Type':
            format === 'csv'
              ? 'text/csv; charset=utf-8'
              : 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
          'Content-Disposition': `attachment; filename="templat-impor-pegawai.${format}"`,
        },
      }
    }),
  )
}
