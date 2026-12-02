import '@testing-library/jest-dom/vitest'
import '@/i18n'
import { cleanup } from '@testing-library/react'
import { afterAll, afterEach, beforeAll } from 'vitest'
import { changeLanguage, defaultLanguage } from '@/i18n'
import { server } from './msw/server'

// jsdom does not implement scrolling. The router's scroll restoration calls it on navigation.
window.scrollTo = () => {}

beforeAll(() => {
  server.listen({ onUnhandledFrame: 'error' })
})

afterEach(async () => {
  cleanup()
  server.resetHandlers()
  window.localStorage.clear()
  await changeLanguage(defaultLanguage)
  window.localStorage.clear()
})

afterAll(() => {
  server.close()
})
