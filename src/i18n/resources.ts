import enCommon from './locales/en/common.json'
import idCommon from './locales/id/common.json'

/**
 * Translation resources, bundled with the app. Each module adds its own namespace here, with one
 * JSON file per language in `locales/<lang>/<namespace>.json`.
 */
export const resources = {
  id: { common: idCommon },
  en: { common: enCommon },
} as const

export const defaultNS = 'common'

export const namespaces = Object.keys(resources.id) as Array<keyof (typeof resources)['id']>
