import { screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { signedOut } from '@/test/msw/handlers'
import { server } from '@/test/msw/server'
import { renderRoute } from '@/test/render'

/** The poses on the page: the hero (from 1024px) and the small BILO above the title. */
function poses(container: HTMLElement) {
  const hero = container.querySelector('.lg\\:flex svg[data-pose]')
  const small = container.querySelector('svg[data-pose].lg\\:hidden')
  return { hero: hero?.getAttribute('data-pose'), small: small?.getAttribute('data-pose') }
}

describe('PublicPage hero (BRD-01)', () => {
  it('greets on the login page: BILO xl beside the form, sm above the title', async () => {
    server.use(signedOut)
    const { container } = renderRoute('/login')

    expect(await screen.findByRole('heading', { level: 1, name: 'Masuk' })).toBeVisible()
    expect(screen.getByText('Halo! Selamat datang kembali.')).toBeInTheDocument()
    expect(screen.getByText('Masuk untuk melanjutkan aktivitasmu hari ini.')).toBeInTheDocument()
    expect(poses(container)).toEqual({ hero: 'welcome', small: 'welcome' })
    expect(container.querySelector('.lg\\:flex svg[data-pose]')).toHaveClass('w-70')
    expect(container.querySelector('svg[data-pose].lg\\:hidden')).toHaveClass('w-18')
    // The greeting is not a second h1, and the form follows the title.
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1)
    expect(screen.getByLabelText(/^Email/)).toBeVisible()
  })

  it('uses the notification pose on forgot password', async () => {
    const { container } = renderRoute('/forgot-password')
    expect(await screen.findByRole('heading', { level: 1, name: 'Lupa kata sandi' })).toBeVisible()
    expect(poses(container)).toEqual({ hero: 'notification', small: 'notification' })
  })

  it('switches to the error pose when the reset link is unusable', async () => {
    const { container } = renderRoute('/reset-password')
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Atur ulang kata sandi' }),
    ).toBeVisible()
    expect(poses(container)).toEqual({ hero: 'error', small: 'error' })
    expect(screen.getByText('Ups, tautannya tidak bisa dipakai.')).toBeInTheDocument()
  })

  it('switches to the error pose when the invitation link is missing', async () => {
    const { container } = renderRoute('/activate')
    expect(await screen.findByRole('heading', { level: 1, name: 'Aktifkan akun' })).toBeVisible()
    expect(poses(container)).toEqual({ hero: 'error', small: 'error' })
  })
})
