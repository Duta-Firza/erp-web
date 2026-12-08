import { test as base, expect } from '@playwright/test'
import { MockApi } from './api'

/** The binding the pages call with each Content-Security-Policy violation (OPS-05). */
const CSP_BINDING = '__erpCspViolation'

/**
 * Playwright's `test` with the mock API installed for every test (signed in as the Group Super
 * Admin by default), and a guard that fails the test on any Content-Security-Policy violation:
 * `vite preview` sends the production CSP (OPS-05), so what the policy blocks fails here first.
 * Import `test` and `expect` from here, not from `@playwright/test`.
 */
export const test = base.extend<{ api: MockApi; cspViolations: string[] }>({
  api: [
    async ({ context }, use) => {
      const api = new MockApi()
      await api.install(context)
      await use(api)
    },
    { auto: true },
  ],
  cspViolations: [
    async ({ context }, use) => {
      const violations: string[] = []
      await context.exposeBinding(CSP_BINDING, (_source, violation: unknown) => {
        violations.push(String(violation))
      })
      await context.addInitScript((binding) => {
        document.addEventListener('securitypolicyviolation', (event) => {
          const report: unknown = Reflect.get(window, binding)
          if (typeof report !== 'function') return
          const where = event.sourceFile ? ` (${event.sourceFile}:${event.lineNumber})` : ''
          report(`${event.effectiveDirective} blocked ${event.blockedURI || 'inline'}${where}`)
        })
      }, CSP_BINDING)
      await use(violations)
      expect(violations, `Content-Security-Policy violations:\n${violations.join('\n')}`).toEqual(
        [],
      )
    },
    { auto: true },
  ],
})

export { expect }
