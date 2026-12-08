import '@testing-library/jest-dom/vitest'
import { onlineManager } from '@tanstack/react-query'
import '@/i18n'
import { cleanup } from '@testing-library/react'
import { toast } from 'sonner'
import { afterAll, afterEach, beforeAll } from 'vitest'
import { changeLanguage, defaultLanguage, loadAllResources } from '@/i18n'
import { resetActiveCompany } from '@/modules/org/active-company'
import { installMatchMedia, resetMedia } from './media'
import { server } from './msw/server'

// jsdom has no matchMedia (used by the shell and the theme), does not implement scrolling (the
// router's scroll restoration calls it) and has no ResizeObserver (Radix's switch measures its
// thumb). They are installed before any test renders.
installMatchMedia()
window.scrollTo = () => {}
window.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
}

beforeAll(async () => {
  server.listen({ onUnhandledFrame: 'error' })
  // The app bundles only `id`'s core strings (OPS-07); tests switch languages freely.
  await loadAllResources()
})

afterEach(async () => {
  cleanup()
  // TanStack Query's online state is global: a test that went offline must not pause the next.
  onlineManager.setOnline(true)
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
