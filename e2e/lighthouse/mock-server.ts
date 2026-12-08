import { spawn } from 'node:child_process'
import { createServer, type IncomingMessage } from 'node:http'
import type { ApprovalDetail, MeResponse } from '../../src/api/generated/model'
import { ids } from '../../src/test/fixtures'
import { dewiLeaveApproval, jokoCorrectionApproval } from '../../src/test/fixtures/approvals'
import { andiAccount } from '../../src/test/fixtures/employees'
import { MockApi, type MockContext, type MockRoute, type MockRouteRequest } from '../support/api'

/*
 * The API behind the Lighthouse run (OPS-07, ADR 0017). It answers with the e2e `MockApi`, so the
 * data stays typed from the generated client, through a small adapter that implements the routing
 * calls `MockApi` makes on Playwright's `BrowserContext` over plain HTTP. It then starts
 * `vite preview` with its `/api` proxy pointed here, and stops it on exit.
 *
 *   pnpm lighthouse:build && node dist-lighthouse/mock-server.js
 *
 * Personas: pages under /login (and the other public pages) are signed out, so `/me` answers 401.
 * Every other page is Andi, an employee and manager in DF with requests waiting for him, so Home
 * shows the Today card and Persetujuan has items. The page is told apart by the `Referer` the
 * browser sends with each API request.
 */

const PREVIEW_PORT = Number(process.env.LIGHTHOUSE_PREVIEW_PORT ?? 4192)
const API_PORT = Number(process.env.LIGHTHOUSE_API_PORT ?? 4193)
const SIGNED_OUT_PAGES = ['/login', '/forgot-password', '/reset-password', '/activate']

type RouteMatcher = RegExp | ((url: URL) => boolean)
type RouteHandler = (route: MockRoute, request: MockRouteRequest) => Promise<void>

/** Records `MockApi`'s routes, like Playwright: a route added later wins over an earlier one. */
class HttpContext implements MockContext {
  private readonly routes: { matcher: RouteMatcher; handler: RouteHandler }[] = []

  async route(matcher: RouteMatcher, handler: RouteHandler): Promise<void> {
    this.routes.unshift({ matcher, handler })
  }

  find(url: URL): RouteHandler | undefined {
    return this.routes.find(({ matcher }) =>
      typeof matcher === 'function' ? matcher(url) : matcher.test(url.href),
    )?.handler
  }
}

function readBody(message: IncomingMessage): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = []
    message.on('data', (chunk: Buffer) => chunks.push(chunk))
    message.on('end', () => resolve(Buffer.concat(chunks)))
    message.on('error', reject)
  })
}

function requestOf(message: IncomingMessage, url: URL, body: Buffer): MockRouteRequest {
  const headers: Record<string, string> = {}
  for (const [name, value] of Object.entries(message.headers)) {
    if (value !== undefined) headers[name] = Array.isArray(value) ? value.join(', ') : value
  }
  return {
    url: () => url.href,
    method: () => message.method ?? 'GET',
    headers: () => headers,
    postData: () => (body.length > 0 ? body.toString('utf8') : null),
    postDataJSON: () => (body.length > 0 ? JSON.parse(body.toString('utf8')) : null),
    postDataBuffer: () => (body.length > 0 ? body : null),
  }
}

/** An approval of DF waiting for Andi at its current step. */
function waitingForAndi(detail: ApprovalDetail): ApprovalDetail {
  return {
    ...detail,
    steps: detail.steps.map((step) =>
      step.step === detail.currentStep
        ? {
            ...step,
            assignees: [
              {
                userId: andiAccount.user.id,
                fullName: andiAccount.user.fullName,
                source: 'resolver',
                status: 'pending',
              },
            ],
          }
        : step,
    ),
  }
}

function isSignedOutPage(referer: string | undefined): boolean {
  if (!referer) return false
  try {
    const { pathname } = new URL(referer)
    return SIGNED_OUT_PAGES.some((page) => pathname === page || pathname.startsWith(`${page}/`))
  } catch {
    return false
  }
}

async function main(): Promise<void> {
  const api = new MockApi()
  const andi: MeResponse = structuredClone(andiAccount)
  api.approvals = [
    { companyId: ids.df, detail: waitingForAndi(dewiLeaveApproval()) },
    { companyId: ids.df, detail: waitingForAndi(jokoCorrectionApproval()) },
  ]
  const context = new HttpContext()
  await api.install(context)

  const server = createServer((message, response) => {
    void (async () => {
      const host = message.headers['x-forwarded-host'] ?? message.headers.host ?? 'localhost'
      const url = new URL(message.url ?? '/', `http://${host}`)
      const handler = context.find(url)
      if (!handler) {
        response.writeHead(404).end()
        return
      }
      api.me = isSignedOutPage(message.headers.referer) ? null : andi
      const body = await readBody(message)
      await handler(
        {
          fulfill: async ({ status = 200, headers = {}, contentType, body: content = '' }) => {
            response.writeHead(status, {
              ...(contentType && { 'Content-Type': contentType }),
              ...headers,
            })
            response.end(content)
          },
        },
        requestOf(message, url, body),
      )
    })().catch((error: unknown) => {
      console.error(error)
      if (!response.headersSent) response.writeHead(500)
      response.end()
    })
  })
  await new Promise<void>((resolve) => server.listen(API_PORT, 'localhost', resolve))
  console.warn(`Mock API listening on http://localhost:${API_PORT}`)

  // `vite preview` serves the production build, with its /api proxy pointed at the mock. Its
  // output passes through, so Lighthouse CI sees the "Local:" line it waits for.
  const preview = spawn(
    'pnpm',
    ['exec', 'vite', 'preview', '--port', String(PREVIEW_PORT), '--strictPort'],
    {
      env: { ...process.env, API_PROXY_TARGET: `http://localhost:${API_PORT}` },
      stdio: 'inherit',
    },
  )
  const stop = () => {
    preview.kill()
    server.close()
  }
  process.on('SIGINT', stop)
  process.on('SIGTERM', stop)
  preview.on('exit', (code) => {
    server.close()
    process.exitCode = code ?? 0
  })
}

void main()
