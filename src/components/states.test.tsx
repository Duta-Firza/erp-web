import { screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { renderWithProviders } from '@/test/render'
import { EmptyState } from './empty-state'
import { ErrorState } from './error-state'
import { NoAccessState, OfflineState, QueryStates } from './query-states'

function pose(container: HTMLElement): string | null {
  return container.querySelector('svg[data-pose]')?.getAttribute('data-pose') ?? null
}

describe('EmptyState', () => {
  it('keeps the icon without an illustration (the compact form)', () => {
    const { container } = renderWithProviders(<EmptyState title="Belum ada data" />)
    expect(pose(container)).toBeNull()
    expect(container.querySelector('.lucide')).not.toBeNull()
  })

  it('shows BILO instead of the icon with an illustration, at md by default', () => {
    const { container } = renderWithProviders(
      <EmptyState illustration="empty" title="Belum ada data" description="Yuk, tambahkan." />,
    )
    expect(pose(container)).toBe('empty')
    expect(container.querySelector('svg[data-pose]')).toHaveClass('w-32')
    expect(container.querySelector('.lucide')).toBeNull()
    expect(screen.getByRole('heading', { name: 'Belum ada data' })).toBeVisible()
  })

  it('takes an illustration size', () => {
    const { container } = renderWithProviders(
      <EmptyState illustration="search" illustrationSize="sm" title="404" />,
    )
    expect(container.querySelector('svg[data-pose="search"]')).toHaveClass('w-18')
  })
})

describe('state components with BILO', () => {
  it.each([
    ['ErrorState', <ErrorState key="e" />, 'error'],
    ['NoAccessState', <NoAccessState key="n" />, 'security'],
    ['OfflineState', <OfflineState key="o" />, 'offline'],
  ])('%s shows BILO at sm by default', (_, element, expected) => {
    const { container } = renderWithProviders(element)
    expect(pose(container)).toBe(expected)
    expect(container.querySelector('svg[data-pose]')).toHaveClass('w-18')
    expect(container.querySelector('svg[data-pose]')).toHaveAttribute('aria-hidden', 'true')
  })

  it.each([
    ['ErrorState', <ErrorState key="e" compact />],
    ['NoAccessState', <NoAccessState key="n" compact />],
    ['OfflineState', <OfflineState key="o" compact />],
  ])('%s keeps the icon when compact', (_, element) => {
    const { container } = renderWithProviders(element)
    expect(pose(container)).toBeNull()
    expect(container.querySelector('.lucide')).not.toBeNull()
  })

  it('keeps the error copy and the retry button', () => {
    renderWithProviders(<ErrorState onRetry={() => {}} />)
    expect(screen.getByRole('alert')).toHaveTextContent('Terjadi kesalahan')
    expect(screen.getByRole('button', { name: 'Coba lagi' })).toBeVisible()
  })

  it('QueryStates passes compact to its states', () => {
    const { container } = renderWithProviders(
      <QueryStates
        compact
        query={{
          data: undefined,
          isPending: false,
          error: new Error('boom'),
          fetchStatus: 'idle',
          refetch: () => {},
        }}
        loading={null}
      >
        {null}
      </QueryStates>,
    )
    expect(screen.getByRole('alert')).toBeVisible()
    expect(pose(container)).toBeNull()
  })
})
