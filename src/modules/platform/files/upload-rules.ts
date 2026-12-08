import { type FileMimeType, FilePurpose } from '@/api/generated/model'

const MB = 1024 * 1024
const IMAGES: readonly FileMimeType[] = ['image/png', 'image/jpeg', 'image/webp']
const XLSX: FileMimeType = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'

export interface UploadRule {
  /** The types the API accepts for the purpose. */
  types: readonly FileMimeType[]
  maxBytes: number
}

/**
 * The upload limits per purpose (PLT-02), mirrored from the API so the browser can refuse a file
 * before uploading it. The API checks again, including the file's first bytes. Keyed by the
 * generated `FilePurpose`, so a new purpose cannot be forgotten here.
 */
export const uploadRules: Record<FilePurpose, UploadRule> = {
  [FilePurpose.group_logo]: { types: IMAGES, maxBytes: 2 * MB },
  [FilePurpose.company_logo]: { types: IMAGES, maxBytes: 2 * MB },
  [FilePurpose.avatar]: { types: IMAGES, maxBytes: 2 * MB },
  [FilePurpose.attachment]: {
    types: ['application/pdf', 'image/png', 'image/jpeg'],
    maxBytes: 10 * MB,
  },
  // PPL-04: the bulk employee import, a company file.
  [FilePurpose.import]: { types: [XLSX, 'text/csv'], maxBytes: 5 * MB },
  // LEV-04, ATT-12: a request's attachment (a doctor's note, a summons), a company file.
  [FilePurpose.request_attachment]: {
    types: ['application/pdf', 'image/png', 'image/jpeg'],
    maxBytes: 10 * MB,
  },
  // OPS-06: a feedback screenshot, a group file of the reporter.
  [FilePurpose.feedback_attachment]: { types: IMAGES, maxBytes: 5 * MB },
}

/** Types by file extension, for browsers that report a wrong or empty type. */
const typesByExtension: Readonly<Record<string, FileMimeType>> = {
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  webp: 'image/webp',
  pdf: 'application/pdf',
  xlsx: XLSX,
  csv: 'text/csv',
}

/**
 * The type to declare for a file: the browser's when the purpose accepts it, otherwise the one its
 * extension names, if the purpose accepts that (Windows browsers often report a `.csv` as
 * `application/vnd.ms-excel`). The API checks the content either way.
 */
export function mimeTypeFor(
  file: { name: string; type: string },
  purpose: FilePurpose,
): FileMimeType | undefined {
  const { types } = uploadRules[purpose]
  const reported = types.find((type) => type === file.type)
  if (reported) return reported
  const extension = file.name.split('.').at(-1)?.toLowerCase() ?? ''
  const fromName = typesByExtension[extension]
  return fromName && types.includes(fromName) ? fromName : undefined
}

/** The problem with a file for a purpose, with the API's code, or `undefined` when it fits. */
export function uploadProblem(
  file: { name?: string; type: string; size: number },
  purpose: FilePurpose,
): 'FILE_TYPE_NOT_ALLOWED' | 'FILE_TOO_LARGE' | 'FILE_EMPTY' | undefined {
  const rule = uploadRules[purpose]
  if (!mimeTypeFor({ name: file.name ?? '', type: file.type }, purpose)) {
    return 'FILE_TYPE_NOT_ALLOWED'
  }
  if (file.size === 0) return 'FILE_EMPTY'
  if (file.size > rule.maxBytes) return 'FILE_TOO_LARGE'
  return undefined
}

/** The accepted types, and their extensions, as an `accept` attribute for a file input. */
export function acceptOf(purpose: FilePurpose): string {
  const { types } = uploadRules[purpose]
  const extensions = Object.entries(typesByExtension)
    .filter(([, type]) => types.includes(type))
    .map(([extension]) => `.${extension}`)
  return [...types, ...extensions].join(',')
}

/** "2 MB" for display. */
export function formatMegabytes(bytes: number): string {
  return `${Math.round(bytes / MB)} MB`
}
