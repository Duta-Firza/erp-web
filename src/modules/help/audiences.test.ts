import { describe, expect, it } from 'vitest'
import { meFixtures } from '@/test/fixtures'
import { andiAccount, dewiAccount } from '@/test/fixtures/employees'
import { audiencesOf } from './audiences'
import { topicsFor } from './content'

describe('audiencesOf', () => {
  it('is everyone without a session', () => {
    expect([...audiencesOf(undefined)]).toEqual(['everyone'])
  })

  it('reads employee, manager, HR and group admin from /me', () => {
    expect([...audiencesOf(dewiAccount)].sort()).toEqual(['employee', 'everyone'])
    expect([...audiencesOf(andiAccount)].sort()).toEqual(['employee', 'everyone', 'manager'])
    expect(audiencesOf(meFixtures.superAdmin).has('group_admin')).toBe(true)
    expect(audiencesOf(meFixtures.companyAdmin).has('hr')).toBe(true)
  })

  it('gives an employee no admin topics', () => {
    const topics = topicsFor(audiencesOf(dewiAccount)).map((topic) => topic.id)
    expect(topics).toContain('getting_started')
    expect(topics).toContain('attendance')
    expect(topics).toContain('account')
    expect(topics).not.toContain('company_admin')
    expect(topics).not.toContain('group_admin')
  })
})
