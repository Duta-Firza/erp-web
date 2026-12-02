import { useCallback, useEffect, useRef, useState } from 'react'
import { completeUpload, createUpload } from '@/api/generated/endpoints/files/files'
import type { FilePurpose, UploadedFile } from '@/api/generated/model'
import { ApiProblem } from '@/api/problem'
import { putWithProgress, StorageUploadError } from './put-with-progress'
import { uploadProblem, uploadRules } from './upload-rules'

export type UploadState =
  | { status: 'idle' }
  | { status: 'uploading'; progress: number }
  | { status: 'failed'; error: unknown }

interface UseFileUploadOptions {
  purpose: FilePurpose
  /** Required for company files (`company_logo`, `attachment`). */
  companyId?: string
}

/** A problem the browser found itself, shaped like the API's so one message map serves both. */
function clientProblem(code: string): ApiProblem {
  return new ApiProblem({
    type: 'about:blank',
    title: code,
    status: 422,
    code,
    detail: code,
    instance: '/api/v1/files/uploads',
    requestId: 'client',
  })
}

function isAbort(error: unknown): boolean {
  return (
    typeof error === 'object' && error !== null && 'name' in error && error.name === 'AbortError'
  )
}

/**
 * Uploads one file (PLT-02): checks its type and size against the purpose, asks the API for a
 * presigned URL, `PUT`s the file straight to storage with progress, then completes the upload,
 * which checks the content and records the file. Resolves with the file's ID and a short-lived
 * URL, or `undefined` when cancelled; failures are in `state` (and rethrown).
 */
export function useFileUpload({ purpose, companyId }: UseFileUploadOptions) {
  const [state, setState] = useState<UploadState>({ status: 'idle' })
  const controller = useRef<AbortController | null>(null)

  useEffect(() => () => controller.current?.abort(), [])

  const upload = useCallback(
    async (file: File): Promise<UploadedFile | undefined> => {
      controller.current?.abort()
      const abort = new AbortController()
      controller.current = abort
      try {
        const problem = uploadProblem(file, purpose)
        const mimeType = uploadRules[purpose].types.find((type) => type === file.type)
        if (problem || !mimeType) throw clientProblem(problem ?? 'FILE_TYPE_NOT_ALLOWED')
        setState({ status: 'uploading', progress: 0 })
        const intent = await createUpload(
          {
            purpose,
            fileName: file.name,
            mimeType,
            sizeBytes: file.size,
            ...(companyId && { companyId }),
          },
          { signal: abort.signal },
        )
        await putWithProgress({
          url: intent.url,
          headers: intent.headers,
          body: file,
          signal: abort.signal,
          onProgress: (progress) => setState({ status: 'uploading', progress }),
        })
        const uploaded = await completeUpload(intent.uploadId, { signal: abort.signal })
        setState({ status: 'idle' })
        return uploaded
      } catch (error) {
        if (isAbort(error)) {
          setState({ status: 'idle' })
          return undefined
        }
        const failure = error instanceof StorageUploadError ? clientProblem('UPLOAD_FAILED') : error
        setState({ status: 'failed', error: failure })
        throw failure
      } finally {
        if (controller.current === abort) controller.current = null
      }
    },
    [purpose, companyId],
  )

  const cancel = useCallback(() => controller.current?.abort(), [])
  const reset = useCallback(() => setState({ status: 'idle' }), [])

  return { state, upload, cancel, reset }
}
