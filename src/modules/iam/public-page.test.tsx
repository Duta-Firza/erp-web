import { screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { signedOut } from '@/test/msw/handlers'
import { server } from '@/test/msw/server'
import { renderRoute } from '@/test/render'

/** The poses on the page: the hero (from 1024px) and the companion row (below 1024px). */
function poses(container: HTMLElement) {
  const hero = container.querySelector('.lg\\:flex svg[data-pose]')
  const small = container.querySelector('.lg\\:hidden svg[data-pose]')
  return { hero: hero?.getAttribute('data-pose'), small: small?.getAttribute('data-pose') }
}

describe('PublicPage hero (BRD-01)', () => {
  it('greets on the login page: BILO xl beside the form, sm beside the greeting', async () => {
    server.use(signedOut)
    const { container } = renderRoute('/login')

    expect(await screen.findByRole('heading', { level: 1, name: 'Masuk' })).toBeVisible()
    // Once in the hero (shown from 1024px) and once in the companion row (shown below).
    expect(screen.getAllByText('Halo! Selamat datang kembali.')).toHaveLength(2)
    expect(screen.getAllByText('Masuk untuk melanjutkan aktivitasmu hari ini.')).toHaveLength(2)
    expect(poses(container)).toEqual({ hero: 'welcome', small: 'welcome' })
    expect(container.querySelector('.lg\\:flex svg[data-pose]')).toHaveClass('w-70')
    expect(container.querySelector('.lg\\:hidden svg[data-pose]')).toHaveClass('w-18')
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
    expect(screen.getAllByText('Ups, tautannya tidak bisa dipakai.')).toHaveLength(2)
  })

  it('switches to the error pose when the invitation link is missing', async () => {
    const { container } = renderRoute('/activate')
    expect(await screen.findByRole('heading', { level: 1, name: 'Aktifkan akun' })).toBeVisible()
    expect(poses(container)).toEqual({ hero: 'error', small: 'error' })
  })
})
