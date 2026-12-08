/*
 * "Status sistem" (OPS-04) test data, typed with the generated models. Relative imports only: the
 * e2e project has no `@/` alias.
 */
import type { SystemOverallStatus, SystemStatus } from '../../api/generated/model'

function minutesAgo(minutes: number): string {
  return new Date(Date.now() - minutes * 60_000).toISOString()
}

function minutesAhead(minutes: number): string {
  return new Date(Date.now() + minutes * 60_000).toISOString()
}

/** A healthy system, or one that is degraded (storage down, an overdue job) or down (no database). */
export function systemStatusFixture(overall: SystemOverallStatus = 'ok'): SystemStatus {
  const degraded = overall !== 'ok'
  const down = overall === 'down'
  return {
    checkedAt: minutesAgo(0.2),
    overall,
    environment: 'staging',
    api: {
      version: '0.1.0',
      release: 'erp-api@4f2c9a1b7d3e',
      startedAt: minutesAgo(600),
      node: '24.11.0',
    },
    worker: {
      status: down ? 'down' : degraded ? 'late' : 'up',
      instances: down
        ? []
        : [
            {
              id: 'worker-7d9f:42',
              version: '0.1.0',
              release: 'erp-api@4f2c9a1b7d3e',
              startedAt: minutesAgo(600),
              lastHeartbeatAt: minutesAgo(degraded ? 3 : 0.4),
            },
          ],
    },
    dependencies: {
      database: {
        status: down ? 'down' : 'up',
        latencyMs: down ? null : 3,
        serverVersion: down ? null : '18.1',
        migration: down ? null : '0042_feedback',
      },
      redis: { status: 'up', latencyMs: 1, serverVersion: '8.2.1', usedMemoryMb: 4.2 },
      storage: { status: degraded ? 'down' : 'up', latencyMs: degraded ? null : 12 },
      smtp: { status: 'up', latencyMs: 48, checkedAt: minutesAgo(2) },
    },
    queues: [
      {
        name: 'leave',
        waiting: 0,
        active: 0,
        delayed: 1,
        failed: degraded ? 1 : 0,
        oldestWaitingSeconds: null,
        recentFailures: degraded
          ? [
              {
                job: 'leave.accrual.tick',
                failedAt: minutesAgo(30),
                attempts: 3,
                reason: 'connect ECONNREFUSED 127.0.0.1:5432',
              },
            ]
          : [],
      },
      {
        name: 'email',
        waiting: 2,
        active: 1,
        delayed: 0,
        failed: 0,
        oldestWaitingSeconds: 40,
        recentFailures: [],
      },
    ],
    scheduledJobs: [
      {
        id: 'leave.accrual.tick',
        queue: 'leave',
        job: 'leave.accrual.tick',
        schedule: { pattern: '0 * * * *', timezone: 'Asia/Jakarta' },
        nextRunAt: minutesAhead(25),
        lastRun: {
          startedAt: minutesAgo(degraded ? 150 : 35),
          finishedAt: minutesAgo(degraded ? 150 : 35),
          status: degraded ? 'failed' : 'ok',
          durationMs: 2100,
        },
        overdue: degraded,
      },
      {
        id: 'people.employments.close:Asia/Jakarta',
        queue: 'people',
        job: 'people.employments.close',
        schedule: { pattern: '0 0 * * *', timezone: 'Asia/Jakarta' },
        nextRunAt: minutesAhead(600),
        lastRun: null,
        overdue: false,
      },
    ],
    integrations: {
      errorTracking: { api: true, worker: true, web: false },
      webPush: true,
      geocoder: 'nominatim',
      mfaEnforced: true,
    },
  }
}
