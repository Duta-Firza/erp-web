/** Headers a page may not set on a request (the browser sets them itself). */
const FORBIDDEN_HEADERS = new Set(['content-length', 'host', 'connection', 'expect'])

/** The direct upload to storage failed: the network, or storage answered with an error status. */
export class StorageUploadError extends Error {
  override readonly name = 'StorageUploadError'
  /** The storage response status, or 0 when there was no response (network, CORS). */
  readonly status: number

  constructor(status: number) {
    super(status === 0 ? 'Upload failed: no response' : `Upload failed: HTTP ${status}`)
    this.status = status
  }
}

interface PutOptions {
  /** The presigned `PUT` URL. */
  url: string
  /** The headers the API asked for (they are part of the signature). */
  headers?: Record<string, string>
  body: Blob
  /** Called with 0 to 1 as the bytes go out. */
  onProgress?: (fraction: number) => void
  signal?: AbortSignal
}

/**
 * Uploads a file straight to object storage with a presigned URL (PLT-02). It uses
 * `XMLHttpRequest`, because `fetch` cannot report upload progress. The request carries no cookies
 * and no API headers: storage is another origin and only trusts the signature.
 */
export function putWithProgress({ url, headers = {}, body, onProgress, signal }: PutOptions) {
  return new Promise<void>((resolve, reject) => {
    if (signal?.aborted) {
      reject(new DOMException('The upload was cancelled.', 'AbortError'))
      return
    }
    const xhr = new XMLHttpRequest()
    xhr.open('PUT', url)
    for (const [name, value] of Object.entries(headers)) {
      if (!FORBIDDEN_HEADERS.has(name.toLowerCase())) xhr.setRequestHeader(name, value)
    }
    xhr.upload.addEventListener('progress', (event) => {
      if (event.lengthComputable && event.total > 0) onProgress?.(event.loaded / event.total)
    })
    const abort = () => xhr.abort()
    signal?.addEventListener('abort', abort, { once: true })
    xhr.addEventListener('loadend', () => signal?.removeEventListener('abort', abort))
    xhr.addEventListener('load', () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        onProgress?.(1)
        resolve()
      } else {
        reject(new StorageUploadError(xhr.status))
      }
    })
    xhr.addEventListener('error', () => reject(new StorageUploadError(0)))
    xhr.addEventListener('timeout', () => reject(new StorageUploadError(0)))
    xhr.addEventListener('abort', () =>
      reject(new DOMException('The upload was cancelled.', 'AbortError')),
    )
    xhr.send(body)
  })
}
