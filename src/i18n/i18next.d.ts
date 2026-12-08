import 'i18next'
import type { defaultNS, resources } from './resources'

declare module 'i18next' {
  interface CustomTypeOptions {
    defaultNS: typeof defaultNS
    // `id` is the source language. The locale test keeps `en` in step with it.
    resources: (typeof resources)['id']
    // Filled in by `interpolation.defaultVariables` (src/i18n/index.ts), so never passed to t().
    defaultVariables: { appName: string; appFullName: string }
  }
}
