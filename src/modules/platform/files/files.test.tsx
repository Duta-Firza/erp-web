import { QueryClientProvider } from '@tanstack/react-query'
import { act, render, renderHook, screen } from '@testing-library/react'
import { HttpResponse, http } from 'msw'
import type { ReactNode } from 'react'
import { describe, expect, it, vi } from 'vitest'
import type { CreateUploadRequest, Upload, UploadedFile } from '@/api/generated/model'
import { isApiProblem } from '@/api/problem'
import { Avatar } from '@/components/avatar'
import { refetchOnImageError } from '@/lib/presigned-image'
import { server } from '@/test/msw/server'
import { createTestQueryClient } from '@/test/render'
import { putWithProgress, StorageUploadError } from './put-with-progress'
import { acceptOf, mimeTypeFor, uploadProblem } from './upload-rules'
import { useFileUpload } from './use-file-upload'

const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])

/** Storage is another origin: it answers the CORS preflight, as the bucket's CORS rule does. */
const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, PUT',
  'Access-Control-Allow-Headers': 'content-type',
}
const preflight = http.options(
  'https://storage.test/*',
  () => new HttpResponse(null, { status: 204, headers: cors }),
)

describe('upload rules', () => {
  it('mirror the API limits per purpose', () => {
    expect(uploadProblem({ type: 'image/png', size: 1024 }, 'company_logo')).toBeUndefined()
    expect(uploadProblem({ type: 'image/gif', size: 1024 }, 'company_logo')).toBe(
      'FILE_TYPE_NOT_ALLOWED',
    )
    expect(uploadProblem({ type: 'application/pdf', size: 1024 }, 'group_logo')).toBe(
      'FILE_TYPE_NOT_ALLOWED',
    )
    expect(uploadProblem({ type: 'image/webp', size: 2 * 1024 * 1024 + 1 }, 'avatar')).toBe(
      'FILE_TOO_LARGE',
    )
    expect(uploadProblem({ type: 'application/pdf', size: 9 * 1024 * 1024 }, 'attachment')).toBe(
      undefined,
    )
    expect(uploadProblem({ type: 'image/png', size: 0 }, 'group_logo')).toBe('FILE_EMPTY')
  })
})

describe('the type of an import file (PPL-04)', () => {
  it('comes from the extension when the browser reports another type', () => {
    // Windows browsers often call a .csv "application/vnd.ms-excel".
    expect(mimeTypeFor({ name: 'pegawai.CSV', type: 'application/vnd.ms-excel' }, 'import')).toBe(
      'text/csv',
    )
    expect(mimeTypeFor({ name: 'pegawai.xlsx', type: '' }, 'import')).toBe(
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    )
    expect(mimeTypeFor({ name: 'cv.pdf', type: 'application/pdf' }, 'import')).toBeUndefined()
    // An extension the purpose does not accept does not help.
    expect(mimeTypeFor({ name: 'foto.csv', type: '' }, 'avatar')).toBeUndefined()
  })

  it('limits imports to 5 MB and lists the extensions for the picker', () => {
    expect(
      uploadProblem({ name: 'a.csv', type: 'text/csv', size: 5 * 1024 * 1024 + 1 }, 'import'),
    ).toBe('FILE_TOO_LARGE')
    expect(acceptOf('import')).toContain('.csv')
    expect(acceptOf('import')).toContain('.xlsx')
  })
})

describe('putWithProgress', () => {
  it('PUTs the body with the signed headers', async () => {
    let received: { type: string | null; size: number } | undefined
    server.use(
      http.put('https://storage.test/erp/tmp/u1', async ({ request }) => {
        received = {
          type: request.headers.get('content-type'),
          size: (await request.arrayBuffer()).byteLength,
        }
        return new HttpResponse(null, { status: 200, headers: cors })
      }),
      preflight,
    )
    const progress: number[] = []
    await putWithProgress({
      url: 'https://storage.test/erp/tmp/u1',
      headers: { 'Content-Type': 'image/png', 'Content-Length': '8' },
      body: new Blob([PNG], { type: 'image/png' }),
      onProgress: (value) => progress.push(value),
    })
    expect(received).toEqual({ type: 'image/png', size: PNG.length })
    expect(progress.at(-1)).toBe(1)
  })

  it('rejects with the storage status', async () => {
    server.use(
      http.put(
        'https://storage.test/erp/tmp/u2',
        () => new HttpResponse(null, { status: 403, headers: cors }),
      ),
      preflight,
    )
    const upload = putWithProgress({
      url: 'https://storage.test/erp/tmp/u2',
      body: new Blob([PNG]),
    })
    await expect(upload).rejects.toBeInstanceOf(StorageUploadError)
    await expect(upload).rejects.toMatchObject({ status: 403 })
  })
})

function wrapper({ children }: { children: ReactNode }) {
  return <QueryClientProvider client={createTestQueryClient()}>{children}</QueryClientProvider>
}

describe('useFileUpload', () => {
  it('presigns, uploads to storage and completes', async () => {
    const intents: CreateUploadRequest[] = []
    server.use(
      http.post('/api/v1/files/uploads', async ({ request }) => {
        intents.push((await request.json()) as CreateUploadRequest)
        return HttpResponse.json<Upload>(
          {
            uploadId: 'up-1',
            url: 'https://storage.test/erp/tmp/up-1',
            headers: { 'Content-Type': 'image/png' },
            expiresAt: '2026-12-03T00:10:00Z',
          },
          { status: 201 },
        )
      }),
      http.put(
        'https://storage.test/erp/tmp/up-1',
        () => new HttpResponse(null, { status: 200, headers: cors }),
      ),
      preflight,
      http.post('/api/v1/files/uploads/up-1/complete', () =>
        HttpResponse.json<UploadedFile>(
          { id: 'file-1', url: 'https://storage.test/erp/shared/file-1' },
          { status: 201 },
        ),
      ),
    )
    const { result } = renderHook(
      () => useFileUpload({ purpose: 'company_logo', companyId: 'company-1' }),
      { wrapper },
    )
    let uploaded: UploadedFile | undefined
    await act(async () => {
      uploaded = await result.current.upload(new File([PNG], 'logo.png', { type: 'image/png' }))
    })
    expect(uploaded).toEqual({ id: 'file-1', url: 'https://storage.test/erp/shared/file-1' })
    expect(intents).toEqual([
      {
        purpose: 'company_logo',
        fileName: 'logo.png',
        mimeType: 'image/png',
        sizeBytes: PNG.length,
        companyId: 'company-1',
      },
    ])
    expect(result.current.state).toEqual({ status: 'idle' })
  })

  it('refuses a wrong type without calling the API, and maps a failed PUT', async () => {
    const { result } = renderHook(() => useFileUpload({ purpose: 'group_logo' }), { wrapper })
    await act(async () => {
      await result.current
        .upload(new File([PNG], 'logo.gif', { type: 'image/gif' }))
        .catch(() => undefined)
    })
    const state = result.current.state
    expect(state.status === 'failed' && isApiProblem(state.error) && state.error.code).toBe(
      'FILE_TYPE_NOT_ALLOWED',
    )

    server.use(
      http.post('/api/v1/files/uploads', () =>
        HttpResponse.json<Upload>(
          {
            uploadId: 'up-2',
            url: 'https://storage.test/erp/tmp/up-2',
            headers: {},
            expiresAt: '2026-12-03T00:10:00Z',
          },
          { status: 201 },
        ),
      ),
      http.put('https://storage.test/erp/tmp/up-2', () => HttpResponse.error()),
      preflight,
    )
    await act(async () => {
      await result.current
        .upload(new File([PNG], 'logo.png', { type: 'image/png' }))
        .catch(() => undefined)
    })
    const failed = result.current.state
    expect(failed.status === 'failed' && isApiProblem(failed.error) && failed.error.code).toBe(
      'UPLOAD_FAILED',
    )
  })
})

describe('presigned images', () => {
  it('refetches a broken image only when its URL may have expired', () => {
    const refetch = vi.fn()
    const loaded = Date.parse('2026-12-03T00:00:00Z')
    const query = { dataUpdatedAt: loaded, refetch }
    refetchOnImageError(query, () => loaded + 10_000)()
    expect(refetch).not.toHaveBeenCalled()
    refetchOnImageError(query, () => loaded + 6 * 60_000)()
    expect(refetch).toHaveBeenCalledTimes(1)
  })

  it('tries a new URL after the old one broke, and falls back to initials meanwhile', () => {
    const onImageError = vi.fn()
    const { rerender, container } = render(
      <Avatar name="Duta Firza" src="https://storage.test/old" onImageError={onImageError} />,
    )
    const image = container.querySelector('img')
    expect(image).not.toBeNull()
    act(() => {
      image?.dispatchEvent(new Event('error'))
    })
    expect(onImageError).toHaveBeenCalledTimes(1)
    expect(container.querySelector('img')).toBeNull()
    expect(screen.getByText('DF')).toBeInTheDocument()

    rerender(
      <Avatar name="Duta Firza" src="https://storage.test/new" onImageError={onImageError} />,
    )
    expect(container.querySelector('img')?.getAttribute('src')).toBe('https://storage.test/new')
  })
})
