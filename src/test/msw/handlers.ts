import { type AnyHandler, HttpResponse, http } from 'msw'
import type { HealthResponse } from '@/api/generated/model'

/**
 * Default request handlers shared by every test: a healthy API. Tests add or override handlers
 * with `server.use(...)`. Unhandled requests fail the test (see setup.ts). Response bodies use the
 * generated API types, so they follow the contract.
 */
export const handlers: AnyHandler[] = [
  http.get('/api/health', () => HttpResponse.json<HealthResponse>({ status: 'ok' })),
]
