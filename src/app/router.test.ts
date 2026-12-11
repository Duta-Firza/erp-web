import { createMemoryHistory } from '@tanstack/react-router'
import { HttpResponse, http } from 'msw'
import { describe, expect, it, vi } from 'vitest'
import { meFixtures } from '@/test/fixtures'
import { server } from '@/test/msw/server'
import { createTestQueryClient } from '@/test/render'
import { createAppRouter, startOpeningLoads } from './router'

function setup(path: string) {
  const queryClient = createTestQueryClient()
  const router = createAppRouter({
    queryClient,
    history: createMemoryHistory({ initialEntries: [path] }),
  })
  const loadRouteChunk = vi.spyOn(router, 'loadRouteChunk')
  let meRequests = 0
  server.use(
    http.get('/api/v1/me', () => {
      meRequests += 1
      return HttpResponse.json(meFixtures.companyAdmin)
    }),
  )
  return { queryClient, router, loadRouteChunk, meRequests: () => meRequests }
}

describe('startOpeningLoads (OPS-08)', () => {
  it("starts the opening page's code and /me together", async () => {
    const { queryClient, router, loadRouteChunk, meRequests } = setup('/df/leave')

    startOpeningLoads(router, queryClient, '/df/leave')

    const loaded = loadRouteChunk.mock.calls.map(([route]) => route.id)
    expect(loaded).toEqual(
      expect.arrayContaining(['/_app', '/_app/$company', '/_app/$company/leave/_tabs/']),
    )
    await vi.waitFor(() => expect(meRequests()).toBe(1))
  })

  it('leaves /me alone on a page that does not check the session', async () => {
    const { queryClient, router, loadRouteChunk, meRequests } = setup('/privacy')

    startOpeningLoads(router, queryClient, '/privacy')

    expect(loadRouteChunk.mock.calls.map(([route]) => route.id)).toContain('/privacy')
    await new Promise((resolve) => setTimeout(resolve, 20))
    expect(meRequests()).toBe(0)
  })
})
