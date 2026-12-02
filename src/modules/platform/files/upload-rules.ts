import { type FileMimeType, FilePurpose } from '@/api/generated/model'

const MB = 1024 * 1024
const IMAGES: readonly FileMimeType[] = ['image/png', 'image/jpeg', 'image/webp']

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
}

/** The problem with a file for a purpose, with the API's code, or `undefined` when it fits. */
export function uploadProblem(
  file: { type: string; size: number },
  purpose: FilePurpose,
): 'FILE_TYPE_NOT_ALLOWED' | 'FILE_TOO_LARGE' | 'FILE_EMPTY' | undefined {
  const rule = uploadRules[purpose]
  if (!rule.types.some((type) => type === file.type)) return 'FILE_TYPE_NOT_ALLOWED'
  if (file.size === 0) return 'FILE_EMPTY'
  if (file.size > rule.maxBytes) return 'FILE_TOO_LARGE'
  return undefined
}

/** The accepted types as an `accept` attribute for a file input. */
export function acceptOf(purpose: FilePurpose): string {
  return uploadRules[purpose].types.join(',')
}

/** "2 MB" for display. */
export function formatMegabytes(bytes: number): string {
  return `${Math.round(bytes / MB)} MB`
}
