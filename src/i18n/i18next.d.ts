import 'i18next'
import type { defaultNS, resources } from './resources'

declare module 'i18next' {
  interface CustomTypeOptions {
    defaultNS: typeof defaultNS
    // `id` is the source language. The locale test keeps `en` in step with it.
    resources: (typeof resources)['id']
  }
}
