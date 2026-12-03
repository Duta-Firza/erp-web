/** How long the object URL lives: revoking it at once can cancel the download in Chromium. */
const KEEP_URL_MS = 10_000

/**
 * Hands a file to the browser as a download (a template, an error report). The object URL is
 * released a little later, once the download has surely started.
 */
export function saveBlob(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = fileName
  link.rel = 'noopener'
  document.body.append(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(url), KEEP_URL_MS)
}
