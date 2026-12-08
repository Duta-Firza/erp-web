import idApprovals from './locales/id/approvals.json'
import idAttendance from './locales/id/attendance.json'
import type idBrand from './locales/id/brand.json'
import idCommon from './locales/id/common.json'
import type idDev from './locales/id/dev.json'
import type idHelp from './locales/id/help.json'
import idIam from './locales/id/iam.json'
import idLeave from './locales/id/leave.json'
import idOrg from './locales/id/org.json'
import idPeople from './locales/id/people.json'
import idPlatform from './locales/id/platform.json'
import type idPrivacy from './locales/id/privacy.json'

/**
 * Translation resources bundled with the app (OPS-07): only `id`, the default language, and only
 * the core namespaces the shell and the everyday pages use. `en` loads on demand (core-en.ts), and
 * the namespaces of rarely opened pages (`lazyNamespaces`) load with their pages (loaders.ts).
 *
 * Each module adds its own namespace, with one JSON file per language in
 * `locales/<lang>/<namespace>.json`: here and in core-en.ts for a core namespace, or in
 * `lazyNamespaces`, loaders.ts and `AllResources` for a lazy one.
 */
export const resources = {
  id: {
    approvals: idApprovals,
    attendance: idAttendance,
    common: idCommon,
    iam: idIam,
    leave: idLeave,
    org: idOrg,
    people: idPeople,
    platform: idPlatform,
  },
} as const

export const defaultNS = 'common'

export type CoreNamespace = keyof (typeof resources)['id']
export const coreNamespaces = Object.keys(resources.id) as CoreNamespace[]

/** Namespaces that load with their pages: the route calls `loadNamespace` before it renders. */
export const lazyNamespaces = ['brand', 'dev', 'help', 'privacy'] as const
export type LazyNamespace = (typeof lazyNamespaces)[number]

/** Every namespace's strings, for typed keys (i18next.d.ts). `id` is the source language. */
export type AllResources = (typeof resources)['id'] & {
  brand: typeof idBrand
  dev: typeof idDev
  help: typeof idHelp
  privacy: typeof idPrivacy
}
