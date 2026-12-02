import enCommon from './locales/en/common.json'
import enDev from './locales/en/dev.json'
import enIam from './locales/en/iam.json'
import idCommon from './locales/id/common.json'
import idDev from './locales/id/dev.json'
import idIam from './locales/id/iam.json'

/**
 * Translation resources, bundled with the app. Each module adds its own namespace here, with one
 * JSON file per language in `locales/<lang>/<namespace>.json`.
 */
export const resources = {
  id: { common: idCommon, dev: idDev, iam: idIam },
  en: { common: enCommon, dev: enDev, iam: enIam },
} as const

export const defaultNS = 'common'

export const namespaces = Object.keys(resources.id) as Array<keyof (typeof resources)['id']>
