/*
 * Work schedules (ATT-02) for the MSW handlers and the Playwright API mock. DF has the default
 * "Reguler", a flexible schedule (Dewi uses it) and a warehouse shift (Andi moves to it next
 * year). Relative imports only.
 */
import type {
  EmployeeSchedule,
  ScheduleDay,
  ScheduleWeek,
  WorkSchedule,
} from '../../api/generated/model'
import { employeeIds } from './employees'
import { currentYear } from './holidays'
import { ids } from './index'

export const scheduleIds = {
  regular: '01938000-0000-7000-8000-0000000050a1',
  flexible: '01938000-0000-7000-8000-0000000050a2',
  warehouse: '01938000-0000-7000-8000-0000000050a3',
  df18Regular: '01938000-0000-7000-8000-0000000050b1',
} as const

const off: ScheduleDay = {
  working: false,
  start: null,
  end: null,
  requiredMinutes: null,
  latestStart: null,
}

function fixedDay(start: string, end: string): ScheduleDay {
  return { working: true, start, end, requiredMinutes: null, latestStart: null }
}

function flexibleDay(requiredMinutes: number, latestStart: string | null): ScheduleDay {
  return { working: true, start: null, end: null, requiredMinutes, latestStart }
}

/** A week from Monday to Sunday. */
export function week(days: readonly ScheduleDay[]): ScheduleWeek {
  const at = (index: number) => days[index] ?? off
  return { 1: at(0), 2: at(1), 3: at(2), 4: at(3), 5: at(4), 6: at(5), 7: at(6) }
}

function schedule(
  id: string,
  code: string,
  name: string,
  fields: Partial<WorkSchedule> & Pick<WorkSchedule, 'type' | 'days'>,
): WorkSchedule {
  return {
    id,
    code,
    name,
    breakMinutes: 60,
    lateGraceMinutes: 0,
    earlyOutGraceMinutes: 0,
    isDefault: false,
    assignedEmployeeCount: 0,
    archivedAt: null,
    createdAt: '2026-12-01T02:00:00Z',
    updatedAt: '2026-12-01T02:00:00Z',
    ...fields,
  }
}

const officeHours = fixedDay('08:00', '17:00')

/** Schedules by company ID, the default first. A fresh copy each call. */
export function scheduleFixtures(): Map<string, WorkSchedule[]> {
  return new Map([
    [
      ids.df,
      [
        schedule(scheduleIds.regular, 'REG', 'Reguler', {
          type: 'fixed',
          days: week([officeHours, officeHours, officeHours, officeHours, officeHours]),
          isDefault: true,
        }),
        schedule(scheduleIds.flexible, 'FLEX', 'Fleksibel Kantor', {
          type: 'flexible',
          days: week([
            flexibleDay(480, '10:00'),
            flexibleDay(480, '10:00'),
            flexibleDay(480, '10:00'),
            flexibleDay(480, '10:00'),
            flexibleDay(480, '10:00'),
          ]),
          lateGraceMinutes: 15,
          assignedEmployeeCount: 1,
        }),
        schedule(scheduleIds.warehouse, 'GDG', 'Shift Gudang', {
          type: 'fixed',
          days: week([
            fixedDay('07:00', '15:00'),
            fixedDay('07:00', '15:00'),
            fixedDay('07:00', '15:00'),
            fixedDay('07:00', '15:00'),
            fixedDay('07:00', '15:00'),
            fixedDay('07:00', '12:00'),
          ]),
          breakMinutes: 30,
          lateGraceMinutes: 10,
          earlyOutGraceMinutes: 5,
          assignedEmployeeCount: 1,
        }),
      ],
    ],
    [
      ids.df18,
      [
        schedule(scheduleIds.df18Regular, 'REG', 'Reguler', {
          type: 'fixed',
          days: week([officeHours, officeHours, officeHours, officeHours, officeHours]),
          isDefault: true,
        }),
      ],
    ],
  ])
}

/** Assignments by company ID: Dewi on the flexible schedule, Andi on the shift from next year. */
export function employeeScheduleFixtures(): Map<string, EmployeeSchedule[]> {
  const ref = (item: WorkSchedule) => ({
    id: item.id,
    code: item.code,
    name: item.name,
    type: item.type,
    archived: false,
  })
  const df = scheduleFixtures().get(ids.df) ?? []
  const flexible = df.find((item) => item.id === scheduleIds.flexible)
  const warehouse = df.find((item) => item.id === scheduleIds.warehouse)
  if (!flexible || !warehouse) return new Map()
  return new Map([
    [
      ids.df,
      [
        {
          id: '01938000-0000-7000-8000-0000000051a1',
          employee: {
            id: employeeIds.dewi,
            employeeNo: 'DF-003',
            fullName: 'Dewi Lestari',
            status: 'active',
          },
          schedule: ref(flexible),
          effectiveFrom: '2026-11-02',
          effectiveTo: null,
          createdAt: '2026-11-01T02:00:00Z',
        },
        {
          id: '01938000-0000-7000-8000-0000000051a2',
          employee: {
            id: employeeIds.andi,
            employeeNo: 'DF-001',
            fullName: 'Andi Wijaya',
            status: 'active',
          },
          schedule: ref(warehouse),
          effectiveFrom: `${currentYear() + 1}-01-04`,
          effectiveTo: null,
          createdAt: '2026-12-01T02:00:00Z',
        },
      ],
    ],
  ])
}
