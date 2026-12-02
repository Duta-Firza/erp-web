import type { AnyHandler } from 'msw'

/**
 * Default request handlers shared by every test. Tests add or override handlers with
 * `server.use(...)`. Unhandled requests fail the test (see setup.ts).
 */
export const handlers: AnyHandler[] = []
