import type {
  CreateUploadRequest,
  FileMimeType,
  FilePurpose,
  Upload,
  UploadedFile,
} from '../../src/api/generated/model'
import type { MockApi, MockContext } from './api'
import { problemResponse } from './api'
import { fieldProblem } from './mock-work-locations'

/** The mocked object storage: presigned URLs point here, and the browser talks to it directly. */
export const STORAGE_ORIGIN = 'https://storage.e2e.test'

const MB = 1024 * 1024

export interface MockUpload {
  purpose: FilePurpose
  mimeType: FileMimeType
  sizeBytes: number
  companyId?: string
  /** What the browser `PUT` to storage, once it did. */
  body?: Buffer
  /** The headers of that `PUT`. */
  headers?: Record<string, string>
}

export interface MockFile {
  purpose: FilePurpose
  mimeType: FileMimeType
  url: string
  /** The bytes stored (the import reads them). */
  body: Buffer
  /** The company of a company file. */
  companyId?: string
}

/** A 2 × 2 blue PNG, served for every stored image. */
export const LOGO_PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAIAAAD91JpzAAAAEElEQVR4nGMQjf0DRAwQCgAkegW5UY/hBAAAAABJRU5ErkJggg==',
  'base64',
)

const limits: Record<FilePurpose, { types: FileMimeType[]; maxBytes: number }> = {
  group_logo: { types: ['image/png', 'image/jpeg', 'image/webp'], maxBytes: 2 * MB },
  company_logo: { types: ['image/png', 'image/jpeg', 'image/webp'], maxBytes: 2 * MB },
  avatar: { types: ['image/png', 'image/jpeg', 'image/webp'], maxBytes: 2 * MB },
  attachment: { types: ['application/pdf', 'image/png', 'image/jpeg'], maxBytes: 10 * MB },
  import: {
    types: ['application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'text/csv'],
    maxBytes: 5 * MB,
  },
  request_attachment: {
    types: ['application/pdf', 'image/png', 'image/jpeg'],
    maxBytes: 10 * MB,
  },
  feedback_attachment: { types: ['image/png', 'image/jpeg', 'image/webp'], maxBytes: 5 * MB },
}

/** Whether the first bytes match the declared type, like the API's magic-number check. */
function contentMatches(body: Buffer, mimeType: FileMimeType): boolean {
  const starts = (...bytes: number[]) => bytes.every((byte, index) => body[index] === byte)
  switch (mimeType) {
    case 'image/png':
      return starts(0x89, 0x50, 0x4e, 0x47)
    case 'image/jpeg':
      return starts(0xff, 0xd8, 0xff)
    case 'image/webp':
      return body.subarray(8, 12).toString('ascii') === 'WEBP'
    case 'application/pdf':
      return body.subarray(0, 4).toString('ascii') === '%PDF'
    case 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet':
      return starts(0x50, 0x4b, 0x03, 0x04)
    case 'text/csv':
      return !body.includes(0)
  }
}

let fileCount = 0

function nextId(kind: 'a' | 'b'): string {
  fileCount += 1
  return `01938000-0000-7000-${kind === 'a' ? 'a000' : 'b000'}-${String(fileCount).padStart(12, '0')}`
}

/**
 * Files (PLT-02): the upload intent (with the purpose limits and rights), and completing it (with
 * the content check). The presigned URL points at STORAGE_ORIGIN, served by `registerStorage`.
 */
export function registerFiles(api: MockApi): void {
  api.on('POST', '/api/v1/files/uploads', ({ body }) => {
    if (!api.me) return problemResponse(401, 'UNAUTHENTICATED')
    const input = body as CreateUploadRequest
    const permission =
      input.purpose === 'group_logo'
        ? 'org.group_settings.update'
        : input.purpose === 'company_logo'
          ? 'org.company.update'
          : undefined
    if (permission && !(api.me.groupPermissions as string[]).includes(permission)) {
      return problemResponse(403, 'FORBIDDEN')
    }
    if ((input.purpose === 'company_logo' || input.purpose === 'import') && !input.companyId) {
      return fieldProblem('COMPANY_REQUIRED', 'companyId')
    }
    if (input.purpose === 'import') {
      const company = api.me.companies.find((candidate) => candidate.id === input.companyId)
      if (!company?.permissions.includes('people.employee.manage')) {
        return problemResponse(403, 'FORBIDDEN')
      }
    }
    const rule = limits[input.purpose]
    if (!rule.types.includes(input.mimeType))
      return fieldProblem('FILE_TYPE_NOT_ALLOWED', 'mimeType')
    if (input.sizeBytes > rule.maxBytes) return fieldProblem('FILE_TOO_LARGE', 'sizeBytes')
    const uploadId = nextId('a')
    api.uploads.set(uploadId, {
      purpose: input.purpose,
      mimeType: input.mimeType,
      sizeBytes: input.sizeBytes,
      companyId: input.companyId,
    })
    return {
      status: 201,
      json: {
        uploadId,
        url: `${STORAGE_ORIGIN}/erp/tmp/${uploadId}?X-Amz-Signature=e2e`,
        headers: { 'Content-Type': input.mimeType },
        expiresAt: new Date(Date.now() + 10 * 60_000).toISOString(),
      } satisfies Upload,
    }
  })
  api.on('POST', '/api/v1/files/uploads/:uploadId/complete', ({ params }) => {
    if (!api.me) return problemResponse(401, 'UNAUTHENTICATED')
    const upload = api.uploads.get(params.uploadId ?? '')
    if (!upload) return problemResponse(404, 'UPLOAD_NOT_FOUND')
    if (!upload.body) return problemResponse(422, 'UPLOAD_INCOMPLETE')
    api.uploads.delete(params.uploadId ?? '')
    if (!contentMatches(upload.body, upload.mimeType)) {
      return problemResponse(422, 'FILE_CONTENT_MISMATCH')
    }
    const id = nextId('b')
    const scope =
      upload.purpose === 'company_logo' || upload.purpose === 'import' ? 'company' : 'shared'
    const url = `${STORAGE_ORIGIN}/erp/${scope}/${upload.purpose}/${id}?X-Amz-Signature=e2e`
    api.files.set(id, {
      purpose: upload.purpose,
      mimeType: upload.mimeType,
      url,
      body: upload.body,
      companyId: upload.companyId,
    })
    return { status: 201, json: { id, url } satisfies UploadedFile }
  })
}

/**
 * The storage origin: answers CORS preflights for the app's origin, records `PUT`s against their
 * upload intent, and serves stored images. `api.storageDown` makes every request fail.
 */
export async function registerStorage(api: MockApi, context: MockContext): Promise<void> {
  await context.route(
    (url) => url.origin === STORAGE_ORIGIN,
    async (route, request) => {
      const origin = request.headers().origin ?? '*'
      const cors = {
        'Access-Control-Allow-Origin': origin,
        'Access-Control-Allow-Methods': 'GET, PUT',
        'Access-Control-Allow-Headers': 'content-type',
        Vary: 'Origin',
      }
      api.storageRequests.push({ method: request.method(), url: request.url() })
      if (api.storageDown) {
        await route.fulfill({ status: 503, headers: cors, body: '' })
        return
      }
      if (request.method() === 'OPTIONS') {
        await route.fulfill({ status: 204, headers: cors, body: '' })
        return
      }
      const path = new URL(request.url()).pathname
      if (request.method() === 'PUT') {
        const uploadId = path.split('/').at(-1) ?? ''
        const upload = api.uploads.get(uploadId)
        if (!upload) {
          await route.fulfill({ status: 403, headers: cors, body: '' })
          return
        }
        if (api.storageDelayMs > 0) await new Promise((r) => setTimeout(r, api.storageDelayMs))
        upload.body = request.postDataBuffer() ?? Buffer.alloc(0)
        upload.headers = request.headers()
        await route.fulfill({ status: 200, headers: cors, body: '' })
        return
      }
      await route.fulfill({
        status: 200,
        headers: { ...cors, 'Content-Type': 'image/png' },
        body: LOGO_PNG,
      })
    },
  )
}
