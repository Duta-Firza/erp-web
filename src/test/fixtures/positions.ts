/*
 * Positions and job levels (ORG-06) for the MSW handlers and the Playwright API mock.
 */
import type { JobLevel, Position } from '../../api/generated/model'
import { departmentIds } from './departments'
import { ids } from './index'

export const jobLevelIds = {
  staff: '01938000-0000-7000-8000-0000000030a1',
  supervisor: '01938000-0000-7000-8000-0000000030a2',
  manager: '01938000-0000-7000-8000-0000000030a3',
} as const

export const positionIds = {
  hrManager: '01938000-0000-7000-8000-0000000031a1',
  accountant: '01938000-0000-7000-8000-0000000031a2',
  operator: '01938000-0000-7000-8000-0000000031a3',
  director: '01938000-0000-7000-8000-0000000031a4',
} as const

const audit = {
  createdAt: '2026-12-02T02:00:00Z',
  createdBy: null,
  updatedAt: '2026-12-02T02:00:00Z',
  updatedBy: null,
}

function level(id: string, name: string, rank: number): JobLevel {
  return { id, name, rank, archivedAt: null, ...audit }
}

/** Job levels by company ID. A fresh copy each call. */
export function jobLevelFixtures(): Map<string, JobLevel[]> {
  return new Map([
    [
      ids.df,
      [
        level(jobLevelIds.staff, 'Staf', 10),
        level(jobLevelIds.supervisor, 'Supervisor', 20),
        level(jobLevelIds.manager, 'Manajer', 30),
      ],
    ],
  ])
}

/** Positions by company ID, with their department and level references. */
export function positionFixtures(): Map<string, Position[]> {
  const position = (
    id: string,
    code: string,
    title: string,
    department: { id: string; code: string; name: string } | null,
    jobLevel: { id: string; name: string; rank: number } | null,
  ): Position => ({
    id,
    code,
    title,
    departmentId: department?.id ?? null,
    department: department ? { ...department, archived: false } : null,
    jobLevelId: jobLevel?.id ?? null,
    jobLevel: jobLevel ? { ...jobLevel, archived: false } : null,
    archivedAt: null,
    ...audit,
  })
  const finance = { id: departmentIds.finance, code: 'FIN', name: 'Keuangan' }
  const production = { id: departmentIds.production, code: 'PRD', name: 'Produksi' }
  return new Map([
    [
      ids.df,
      [
        position(positionIds.hrManager, 'HR-MGR', 'Manajer HR', null, {
          id: jobLevelIds.manager,
          name: 'Manajer',
          rank: 30,
        }),
        position(positionIds.accountant, 'ACC-STF', 'Staf Akuntansi', finance, {
          id: jobLevelIds.staff,
          name: 'Staf',
          rank: 10,
        }),
        position(positionIds.operator, 'OPR', 'Operator Produksi', production, null),
        position(positionIds.director, 'DIR', 'Direktur Utama', null, null),
      ],
    ],
  ])
}
