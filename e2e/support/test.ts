import { test as base } from '@playwright/test'
import { MockApi } from './api'

/**
 * Playwright's `test` with the mock API installed for every test (signed in as the Group Super
 * Admin by default). Import `test` and `expect` from here, not from `@playwright/test`.
 */
export const test = base.extend<{ api: MockApi }>({
  api: [
    async ({ context }, use) => {
      const api = new MockApi()
      await api.install(context)
      await use(api)
    },
    { auto: true },
  ],
})

export { expect } from '@playwright/test'
