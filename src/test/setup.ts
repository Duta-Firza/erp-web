import '@testing-library/jest-dom/vitest'
import '@/i18n'
import { cleanup } from '@testing-library/react'
import { toast } from 'sonner'
import { afterAll, afterEach, beforeAll } from 'vitest'
import { changeLanguage, defaultLanguage } from '@/i18n'
import { resetActiveCompany } from '@/modules/org/active-company'
import { installMatchMedia, resetMedia } from './media'
import { server } from './msw/server'

// jsdom has no matchMedia (used by the shell and the theme) and does not implement scrolling (the
// router's scroll restoration calls it). Both are installed before any test renders.
installMatchMedia()
window.scrollTo = () => {}

beforeAll(() => {
  server.listen({ onUnhandledFrame: 'error' })
})

afterEach(async () => {
  cleanup()
  // Sonner keeps toasts in module state: drop them so they do not show up in the next test.
  toast.dismiss()
  resetActiveCompany()
  server.resetHandlers()
  await changeLanguage(defaultLanguage)
  window.localStorage.clear()
  resetMedia()
  document.documentElement.className = ''
  document.documentElement.removeAttribute('style')
})

afterAll(() => {
  server.close()
})
