import enApprovals from './locales/en/approvals.json'
import enAttendance from './locales/en/attendance.json'
import enBrand from './locales/en/brand.json'
import enCommon from './locales/en/common.json'
import enDev from './locales/en/dev.json'
import enIam from './locales/en/iam.json'
import enLeave from './locales/en/leave.json'
import enOrg from './locales/en/org.json'
import enPeople from './locales/en/people.json'
import enPlatform from './locales/en/platform.json'
import idApprovals from './locales/id/approvals.json'
import idAttendance from './locales/id/attendance.json'
import idBrand from './locales/id/brand.json'
import idCommon from './locales/id/common.json'
import idDev from './locales/id/dev.json'
import idIam from './locales/id/iam.json'
import idLeave from './locales/id/leave.json'
import idOrg from './locales/id/org.json'
import idPeople from './locales/id/people.json'
import idPlatform from './locales/id/platform.json'

/**
 * Translation resources, bundled with the app. Each module adds its own namespace here, with one
 * JSON file per language in `locales/<lang>/<namespace>.json`.
 */
export const resources = {
  id: {
    approvals: idApprovals,
    attendance: idAttendance,
    brand: idBrand,
    common: idCommon,
    dev: idDev,
    iam: idIam,
    leave: idLeave,
    org: idOrg,
    people: idPeople,
    platform: idPlatform,
  },
  en: {
    approvals: enApprovals,
    attendance: enAttendance,
    brand: enBrand,
    common: enCommon,
    dev: enDev,
    iam: enIam,
    leave: enLeave,
    org: enOrg,
    people: enPeople,
    platform: enPlatform,
  },
} as const

export const defaultNS = 'common'

export const namespaces = Object.keys(resources.id) as Array<keyof (typeof resources)['id']>
