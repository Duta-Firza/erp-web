import '@/lib/zod-config'
import '@/i18n'
import './index.css'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { getClientConfig } from '@/api/generated/endpoints/platform/platform'
import { App } from '@/app/app'
import { i18nReady } from '@/i18n'
import { listenForInstallPrompt } from '@/lib/install-prompt'
import { catchEarlyErrors, reportError, startMonitoring } from '@/lib/monitoring'

const rootElement = document.getElementById('root')
if (!rootElement) throw new Error('The #root element is missing from index.html')

// Errors before the error tracking is ready wait in a small buffer (OPS-04).
catchEarlyErrors()
// Bantuan's "Pasang sekarang" needs the browser's install prompt, which fires early (OPS-06).
listenForInstallPrompt()

// An English device loads its strings first (OPS-07: only `id` is bundled), so nothing flashes.
void i18nReady.then(() => {
  createRoot(rootElement, {
    // React's root handlers (OPS-04). Route error pages report theirs too; each error is sent once.
    onUncaughtError: (error) => reportError(error, { tags: { source: 'react' } }),
    onCaughtError: (error) => reportError(error, { tags: { source: 'react' } }),
  }).render(
    <StrictMode>
      <App />
    </StrictMode>,
  )
  // After the first render: the API says whether error tracking is on (no DSN: no Sentry code).
  setTimeout(() => void startMonitoring({ loadConfig: () => getClientConfig() }), 0)
})
