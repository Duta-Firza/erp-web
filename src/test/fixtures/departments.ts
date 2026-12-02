/*
 * Departments (ORG-05) for the MSW handlers and the Playwright API mock. DF has a branch seven
 * levels deep (deeper than the four indented levels) and an archived department.
 */
import type { Department } from '../../api/generated/model'
import { ids } from './index'

export const departmentIds = {
  board: '01938000-0000-7000-8000-0000000020a1',
  operations: '01938000-0000-7000-8000-0000000020a2',
  production: '01938000-0000-7000-8000-0000000020a3',
  line: '01938000-0000-7000-8000-0000000020a4',
  shift: '01938000-0000-7000-8000-0000000020a5',
  team: '01938000-0000-7000-8000-0000000020a6',
  squad: '01938000-0000-7000-8000-0000000020a7',
  finance: '01938000-0000-7000-8000-0000000020b1',
  accounting: '01938000-0000-7000-8000-0000000020b2',
  oldMarketing: '01938000-0000-7000-8000-0000000020c1',
  general: '01938000-0000-7000-8000-0000000020d1',
} as const

export function department(
  id: string,
  code: string,
  name: string,
  parentId: string | null,
  archivedAt: string | null = null,
): Department {
  return {
    id,
    code,
    name,
    parentId,
    headEmployeeId: null,
    head: null,
    archivedAt,
    createdAt: '2026-12-02T02:00:00Z',
    createdBy: null,
    updatedAt: '2026-12-02T02:00:00Z',
    updatedBy: null,
  }
}

/** Departments by company ID. A fresh copy each call. */
export function departmentFixtures(): Map<string, Department[]> {
  const d = departmentIds
  return new Map([
    [
      ids.df,
      [
        department(d.board, 'DIR', 'Direksi', null),
        department(d.operations, 'OPS', 'Operasional', d.board),
        department(d.production, 'PRD', 'Produksi', d.operations),
        department(d.line, 'LN-1', 'Lini Perakitan 1', d.production),
        department(d.shift, 'SFT-P', 'Shift Pagi', d.line),
        department(d.team, 'TIM-A', 'Tim Perakitan A', d.shift),
        department(d.squad, 'REG-1', 'Regu Kendali Mutu Satu', d.team),
        department(d.finance, 'FIN', 'Keuangan', null),
        department(d.accounting, 'ACC', 'Akuntansi', d.finance),
        department(d.oldMarketing, 'MKT-OLD', 'Pemasaran Lama', null, '2026-11-01T00:00:00Z'),
      ],
    ],
    [ids.df18, [department(d.general, 'GEN', 'Umum', null)]],
  ])
}
