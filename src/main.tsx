import '@/lib/zod-config'
import '@/i18n'
import './index.css'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from '@/app/app'
import { i18nReady } from '@/i18n'
import { listenForInstallPrompt } from '@/lib/install-prompt'

const rootElement = document.getElementById('root')
if (!rootElement) throw new Error('The #root element is missing from index.html')

// Bantuan's "Pasang sekarang" needs the browser's install prompt, which fires early (OPS-06).
listenForInstallPrompt()

// An English device loads its strings first (OPS-07: only `id` is bundled), so nothing flashes.
void i18nReady.then(() =>
  createRoot(rootElement).render(
    <StrictMode>
      <App />
    </StrictMode>,
  ),
)
