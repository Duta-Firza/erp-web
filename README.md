# erp-web

Web app and PWA for **BILO by Duta Firza**, the Duta Firza Group ERP.

This repository is a submodule of the superproject [Duta-Firza/erp](https://github.com/Duta-Firza/erp).
The superproject holds all documentation, specs, the roadmap and the progress board. Clone the
superproject, not this repo alone:

```bash
git clone --recurse-submodules https://github.com/Duta-Firza/erp.git
```

**Status:** web skeleton (FND-06), design foundation with the responsive app shell (FND-08), CI
(FND-09) and the generated API client (FND-07). Feature work starts with Phase 1.

## Stack

Vite, React, TypeScript (strict), TanStack Router (file-based) and TanStack Query, Tailwind CSS 4 with
shadcn/ui (Radix, zinc base), i18next (`id` default, `en`), vite-plugin-pwa (Workbox), Vitest with
Testing Library and MSW, Playwright, Biome, pnpm. See the superproject's
`docs/01-architecture/frontend-architecture.md` and ADR 0004.

## Requirements

- Node.js 24 (`.node-version`)
- pnpm 10 (`corepack enable` picks the version pinned in `package.json`)

## Getting started

```bash
pnpm install
cp .env.example .env.local   # optional, only to override defaults
pnpm dev                     # http://localhost:5173
```

The dev server proxies `/api` to the API at `http://localhost:3000`, so the browser always talks to its
own origin, as it will behind the production reverse proxy. Set `API_PROXY_TARGET` in `.env.local` to
point it elsewhere. Variables prefixed with `VITE_` end up in the browser bundle: never put secrets in
them. `VITE_ENABLE_SHOWCASE=true` turns on the component gallery in a production build (the e2e build
does this; `pnpm dev` always has it).

`pnpm dev` also shows the TanStack Query and Router devtools buttons at the bottom corners. Press
**⌥⇧D** (Alt+Shift+D) to hide them when they cover a control, and again to show them. The choice is
remembered in this browser (`erp.devtools.hidden`). They never print.

## Scripts

| Script | What it does |
|---|---|
| `pnpm dev` | Dev server on port 5173 (strict), with the `/api` proxy |
| `pnpm build` | Typecheck, then production build into `dist/` (includes the service worker) |
| `pnpm preview` | Serves `dist/` on port 4173, with the same `/api` proxy and the production security headers and CSP (OPS-05) |
| `pnpm lint` | Biome lint and format check (`pnpm lint:fix` applies safe fixes) |
| `pnpm format` | Biome format, writing changes |
| `pnpm typecheck` | `tsc -b` over the app, tests and config projects |
| `pnpm test` | Unit and component tests (Vitest, jsdom, MSW) |
| `pnpm test:e2e` | Builds, serves the build and runs Playwright at 360, 768 and 1280 px (`E2E_PORT` serves on another port than 4173) |
| `pnpm gen:api` | Takes `openapi.json` from `../erp-api` at `origin/main` into `openapi/openapi.json` and regenerates `src/api/generated/` |
| `pnpm gen:api:check` | Regenerates from the committed spec and fails if `src/api/generated/` changes (CI) |
| `pnpm gen:pwa-assets` | Regenerates the PWA icons in `public/` from `public/favicon.svg` |
| `pnpm check:bundle` | Checks the gzip sizes of the last build against the bundle budget (`scripts/check-bundle-size.mjs`) |
| `pnpm lighthouse` | Builds the mock API and runs Lighthouse CI on the last build (`lighthouserc.json`), then prints the scores |

The first `pnpm test:e2e` needs a browser: `pnpm exec playwright install chromium`.

## Layout

```
src/
├── app/          # providers, router and query client setup, PWA registration
├── routes/       # TanStack Router file routes (routeTree.gen.ts is generated, and committed)
├── modules/      # feature code per module (attendance, leave, ...)
├── components/   # shared design-system components; ui/ holds the shadcn primitives
├── api/          # generated API client and fetch wrapper (FND-07)
├── lib/          # utilities
├── i18n/         # i18next setup; locales/<lang>/<namespace>.json
└── test/         # Vitest setup, MSW server and render helpers
e2e/              # Playwright specs; routes.ts lists every route for the responsive check;
                  # support/ holds the mock API every test runs against
```

## Conventions

- **Routes.** Add a file under `src/routes/`. The Vite plugin regenerates `src/routeTree.gen.ts`
  during `pnpm dev` and `pnpm build`. Commit it. Add the route to `e2e/routes.ts`.
- **Text.** Every user-facing string goes through i18next, with both `id` and `en`. The voice is
  friendly professional (BRD-02, the superproject's `docs/03-design/voice-and-tone.md`): the
  Indonesian UI says "kamu" and "-mu", never "Anda", in short, simple sentences. Keys are typed, and a
  test fails when `id` and `en` have different keys.
- **Loading the strings (OPS-07).** Only `id`'s core namespaces are bundled (`src/i18n/resources.ts`).
  English loads in one chunk (`core-en.ts`) before the first render for a device or user that chose
  it. Namespaces of rarely opened pages (`lazyNamespaces`: `brand`, `dev`, `privacy`) load with their
  page: the route calls `loader: () => loadNamespace('<ns>')`, or the page uses `useLazyNamespace`
  (`src/i18n/lazy-namespaces.ts`), which reports loading, ready or failed. A new namespace is either
  core (add it to `resources.ts` and `core-en.ts`) or lazy (add it to `lazyNamespaces`, `loaders.ts`
  and `AllResources`). `e2e/english.spec.ts` opens every route in English and fails on raw keys.
- **Keep route files light.** Search validation and `beforeLoad` stay in the entry chunk, so they
  import only small, component-free helpers (for example `holiday-search.ts`, `lib/day.ts`).
- **Product name.** It lives in `src/app/brand.ts` only (`APP_NAME`, `APP_FULL_NAME`). Strings use the
  i18n default variables `{{appName}}` and `{{appFullName}}`; the manifest, `index.html` and the push
  fallback title read the file directly.
- **UI primitives.** Add shadcn components with `pnpm dlx shadcn@latest add <name>`, then run
  `pnpm lint:fix`.
- **Responsive.** No horizontal scrolling at any width. `e2e/responsive.spec.ts` checks every route in
  `e2e/routes.ts` at the three widths and saves screenshots to `test-results/screenshots/`.
- **E2E without an API.** Import `test` and `expect` from `e2e/support/test.ts`: every test gets a
  mock API (`e2e/support/api.ts`) that answers `/api/...` with data typed by the generated client,
  signed in as the Group Super Admin by default. Change it per test (`api.signOut()`, `api.me = …`,
  `api.on('GET', '/api/v1/…', handler)`). Its admin personas have 2FA on and verified; an account
  signs in with a second factor only when the test adds it to `api.mfaLogins` (`MOCK_TOTP_CODE`
  confirms, `e2e/support/mock-mfa.ts`), and a `/me` with `mfa.setupRequired` restricts every other
  endpoint, as the API does.

## Security headers and CSP

Production gets its security headers and Content-Security-Policy from Caddy (the superproject's
`infra/caddy/security.caddy`, OPS-05). `src/app/security-headers.ts` holds the same policy, and
`vite preview` sends it, so the e2e suite runs under it. A shared fixture in `e2e/support/test.ts`
fails a test on any `securitypolicyviolation` event.

- Scripts are strict (`script-src 'self'`): no inline scripts, no `eval` or `new Function`. zod runs
  in jitless mode for that reason (`src/lib/zod-config.ts`, imported first in `main.tsx`).
- Styles allow `'unsafe-inline'`, because sonner and the Radix dialogs insert `<style>` elements.
- Images may come from `data:`, `blob:`, the map tiles and the object storage. `fetch` may reach the
  same origin, the object storage and, with a DSN, Sentry's ingest host.
- A new external origin needs both files changed together, and a test.
- The dev server sends no CSP: its React refresh preamble is an inline script.

## API client

The API contract is erp-api's OpenAPI document (ADR 0007). erp-web keeps a committed copy in
`openapi/openapi.json`, because its CI cannot read the erp-api repository, and generates TanStack Query
hooks and types from it with orval into `src/api/generated/`. **Never edit generated files or write API
types by hand.**

- After an API change is merged in erp-api, run `pnpm gen:api` inside the superproject (it needs
  `../erp-api`), then commit `openapi/` and `src/api/generated/` together. CI runs `pnpm gen:api:check`
  and fails when they disagree.
- `pnpm gen:api` reads the spec from a git ref of `../erp-api` (it fetches, then takes
  `origin/main:openapi.json`), never from its working tree, so unmerged API work cannot leak into the
  client. `API_SPEC_REF=<ref>` picks another ref, `API_SPEC_FILE=<path>` copies a file, and
  `API_SPEC_SOURCE=committed` only regenerates from the committed copy.
- Use the generated hooks, for example `useGetHealth()` from
  `src/api/generated/endpoints/health/health`.
- Every request goes through `src/api/client.ts`: same-origin `/api`, `credentials: 'include'`, JSON, a
  UUIDv7 `X-Request-Id`, `Accept-Language`, and `X-Company-Id` once the tenant context registers itself
  with `setCompanyIdProvider` (ORG-03).
- Errors are thrown as `ApiProblem` (`src/api/problem.ts`), which carries the RFC 9457 problem document
  with its `status` and `code`. Show users `problemMessage(t, error)`: it translates `errors.<CODE>` from
  the common namespace, with a generic fallback. Network failures are `NETWORK_ERROR` (status 0), error
  responses without a problem body are `UNEXPECTED_RESPONSE`. Queries never retry 4xx responses.
- In tests, MSW handlers (`src/test/msw/handlers.ts`) return bodies typed with the generated models.
  Shared test data (users, companies, problem documents) lives in `src/test/fixtures/`.

## Authentication

Sessions are an `HttpOnly` cookie set by the API (IAM-01, ADR 0005); the web app never sees the token.

- `GET /api/v1/me` is the session probe (`src/modules/iam/session.ts`). The pathless `_app` layout's
  `beforeLoad` loads it and sends visitors without a session to `/login?redirect=<path>`. Only
  same-origin paths are honoured as redirect targets (`src/lib/safe-redirect.ts`).
- A `401 UNAUTHENTICATED` from any other call of a signed-in user raises the session-expired signal
  (`src/app/query-client.ts`): the cache is cleared, a toast explains why, and the login page opens
  with a redirect back.
- `/privacy` ("Kebijakan privasi", OPS-05) is public, like the sign-in pages, and outside any company.
  The public pages' footer, "Akun saya" and the location notice link to it.
- **Two-factor authentication** (OPS-05, ADR 0016). With 2FA on, `POST /auth/login` answers
  `mfa_required` and the login page shows "Verifikasi dua langkah" (`src/modules/iam/mfa/`): a code
  from the authenticator app or a recovery code, sent to `POST /auth/mfa/verify` with the `erp_mfa`
  challenge cookie. An account whose roles require 2FA and that has none is restricted: `/me` says
  `mfa.setupRequired` and every other call answers `403 MFA_SETUP_REQUIRED`. The `_app` guard and the
  fetch wrapper (through `MfaSetupRedirect`) then open `/two-factor-setup?redirect=…`, outside the
  shell, which reads `/me` fresh. "Akun saya → Keamanan" (`/account/security`, setup at
  `/account/security/setup`) turns it on, makes new recovery codes and turns it off when allowed;
  the Group Super Admin resets another user's 2FA from the group user detail. Recovery codes live in
  memory only, and "Unduh (.txt)" builds the file in the browser. The QR code is an SVG data URL
  from the API: the web draws nothing.
- Sign-out is in the More page and in the user menu at the bottom of the rail or sidebar, behind a
  ConfirmSheet.
- Forms use react-hook-form with zod schemas for client-side validation. API types still come only
  from the generated client.

## CI

`.github/workflows/ci.yml` runs on every pull request and on pushes to `main`, in parallel jobs:
- **Checks:** `pnpm install --frozen-lockfile`, `pnpm gen:api:check`, `biome ci`, typecheck, unit
  tests, build, the bundle size budget, a check that `src/routeTree.gen.ts` is committed, and
  `pnpm audit --prod --audit-level high`.
- **E2E (1/4 … 4/4):** the Playwright suite (Chromium, three widths, axe in both themes), split with
  `--shard` across four jobs. Each builds the app itself.
- **Lighthouse:** Lighthouse CI on the mobile preset (below).
- **CI:** one status that passes only when the checks, every shard and Lighthouse passed.

On failure a shard uploads its Playwright report as `playwright-report-<shard>`; on success the
screenshots are uploaded as `screenshots-<shard>`, ready for the PR description. A PR merges only when
CI is green. Run one shard locally with `pnpm exec playwright test --shard=2/4`. Dependabot proposes npm updates weekly (minor and patch grouped) and GitHub Actions updates
monthly.

**Performance (OPS-07, ADR 0017).**
- **The bundle budget:** `scripts/check-bundle-size.mjs` reads the build manifest
  (`dist/.vite/manifest.json`) and gzips each file. It checks the initial JS (the entry and its static
  imports), the initial CSS, the largest route chunk and the largest other lazy chunk, prints each
  with its budget and headroom, and writes them to the job summary. Budgets ratchet down to the new
  size plus 10% when an improvement lands. Raising one needs a reason in the PR description.
- **Lighthouse:** the `Lighthouse` job audits `/login`, `/df`, `/df/attendance`, `/df/leave` and
  `/df/approvals` on the mobile preset (simulated throttling), 3 runs each, and asserts the targets on
  the median run (`lighthouserc.json`). The build is served by `vite preview`, whose `/api` proxy
  points at `e2e/lighthouse/mock-server.ts`: the e2e `MockApi` behind a small HTTP adapter, bundled
  with `vite build --ssr`. `/login` is signed out; the other pages are Andi, an employee and manager
  in DF with requests waiting. The reports are uploaded as the `lighthouse-reports` artifact (14
  days), never to a public store, and the job summary shows each URL's scores. Locally:
  `pnpm build && pnpm lighthouse` (needs Chrome, or `CHROME_PATH`). Accessibility and best practices
  fail the job. Performance, LCP, TBT and CLS still warn: the data pages (`/df`, `/df/leave`,
  `/df/approvals`) miss them after the first improvements, and lowering a target needs the owner's
  agreement (OPS-07, open question 1).

## Design system

The rules live in the superproject's `docs/03-design/`. In this repo:

- **Tokens** are CSS variables in `src/index.css` (light in `:root`, dark in `.dark`), mapped to Tailwind
  utilities with `@theme`. Use `bg-primary`, `text-muted-foreground`, `bg-success/12` and so on, never
  raw palette colors.
- **Theme**: light, dark or system (`src/app/theme/`). `public/theme-init.js` applies the saved theme
  before the first paint; keep it in step with `src/app/theme/theme.ts` (a test runs it).
- **App shell** (`src/components/shell/`): top app bar and bottom tab bar on mobile, icon rail on tablet,
  grouped sidebar on desktop. Navigation items are in `src/app/navigation.ts`. Printing (or "Save as
  PDF") shows the page content only: the shell's navigation, banners and toasts carry `print:hidden`,
  and `src/index.css` keeps the colors on paper. Give anything new that floats over the page
  `print:hidden` too, and `break-inside-avoid` to cards that should not split across pages.
- **Components** (`src/components/`): PageHeader, List/ListItem, StatCard, StatusBadge, FormField,
  StickyActionBar, ResponsiveDialog, ConfirmSheet, EmptyState, ErrorState, OfflineBanner,
  SegmentedControl, OtpInput, RecoveryCodeList, QrCodeImage (OPS-05), and the shadcn primitives in
  `ui/`. `PasswordConfirmSheet` (`src/modules/iam/mfa/`) confirms sensitive account changes with the
  password when the sign-in is not recent.
- **BILO** (`src/components/bilo/`, BRD-01, ADR 0014): the mascot drawn as SVG from shared parts and a
  typed pose registry. Use `<BiloIllustration pose="empty" size="md" />` (decorative unless it gets a
  `title`), or the components that carry it: `EmptyState` (`illustration`), `ErrorState`,
  `NoAccessState` and `OfflineState` (BILO at `sm`, `compact` keeps the icon), `BiloLoading`,
  `BiloSuccess`, `BiloHero` (the public pages) and `BiloGreeting`. Lists keep skeletons, buttons keep
  spinners, and toasts and form validation never show BILO.
- **Gallery**: `/dev/components` shows every component and `/dev/brand` is the brand guideline page.
  Both are linked from the More page when enabled.

## Error reporting (OPS-04)

`src/lib/monitoring.ts` reports unexpected errors to Sentry (ADR 0015), and only when the API's public
`GET /api/v1/client-config` returns a browser DSN. Only then does it load `@sentry/react`, with a
dynamic `import()` (`monitoring-sentry.ts`). Builds and environments without a DSN, including
development, e2e and Lighthouse, load no Sentry code, and the SDK chunk is left out of the precache.
- **What is reported:** uncaught errors and unhandled rejections, React's root handlers, the route
  error pages (`RouteErrorPage`, `SessionErrorPage`) and service worker errors. The worker posts
  `erp:sw-error` to an open window, which reports it with `source: service-worker`. API problems below
  500, the 5xx the API reported itself, offline failures and aborted requests are not reported. A
  missing chunk after a deploy is a warning. Errors raised before the SDK loads wait in a buffer (at
  most 20).
- **Privacy:** `monitoring-scrub.ts` matches erp-api's scrubber. URLs lose their query and fragment,
  the route ID (`/_app/$company/attendance/`) replaces the URL, the user is `{ id }` only, emails,
  phones, coordinates and tokens are masked, only allowlisted tags stay, and console and DOM
  breadcrumbs are dropped. Never put names or user text into an error message.
- **Release:** `__APP_RELEASE__` is `erp-web@<git SHA>`, from `APP_RELEASE` (CI sets it from
  `GITHUB_SHA`), else `git rev-parse`, else `dev`. The build writes hidden source maps for the deploy
  to upload (OPS-01). They are never referenced, served or precached.

## Bantuan (OPS-06)

The in-app guides live in `src/modules/help/`, as typed data with strings in the lazy `help` namespace
(no Markdown, no parser):
- **Content:** `content/articles.ts` (33 articles in 8 topics, in `helpArticleIds` order) and
  `locales/<lang>/help.json` under `articles.<id>` (`title`, `summary`, `keywords`, `body.*`). Steps can
  carry UI hints (`UiHintChip`) that name the real control's i18n key, such as
  `common:clockButton.in`, so a renamed button fails `content/help-content.test.ts` until its guide is
  updated in the same PR.
- **The "?" of a page:** `PageHeader help={pageHelp.<page>}` (`content/page-help.ts`) opens the article in
  `HelpSheet` (a bottom sheet, a dialog, or a side panel from 1024 px) without leaving the page. The
  sheet and the guides load on first use.
- **Search:** `help-search.ts`, in-house: prefix matches, accents ignored, ranked title > keywords >
  summary > body, at most 20 results.
- **Routes:** `/help` and `/help/$articleId` sit outside `_app`. Offline (`onlineManager`), their guard
  skips the session check, so Bantuan opens from the precache even after a reload.
- **Kirim masukan:** `FeedbackProvider` (root layout) mounts the form once; `useFeedback().open({
  category, requestId, errorEventId, articleId })` opens it from Bantuan, the user menu, an article
  ("Apakah ini membantu?") and "Laporkan masalah" on every `ErrorState` (signed in only). The form and
  its strings load on first use. `feedback-context.ts` builds the context (the path only, never the
  query or fragment; the active company only when the user can open it). The screenshot uses the
  PLT-02 upload with `feedback_attachment`. "Masukan saya" is `/help/feedback`; the Group Super
  Admins' inbox is `/group/feedback` with the detail at `/group/feedback/$feedbackId` (strings in the
  `help` namespace, loaded by the routes).
- **Install guide:** `install-app` holds the platform steps. PLT-04's `InstallGuideSheet` renders its
  iPhone tab (`ios-install-steps.tsx`). `src/lib/install-prompt.ts` keeps the browser's
  `beforeinstallprompt` from start-up for "Pasang sekarang".

## PWA

The app is installable (manifest, icons) and precaches the app shell with Workbox, including the Latin
subsets of the self-hosted Inter font. Unknown navigations fall back to `index.html`, but `/api/*` is
never served from the service worker. Updates use the "prompt" strategy: when a new version is
waiting, a toast offers "Muat ulang" (reload), and until then the current version keeps running, so a
reload never interrupts a form.
The icons show BILO's head on Navy. `public/favicon.svg` is generated from `src/components/brand-mark.tsx`
(`UPDATE_FAVICON=1 pnpm test brand-mark`; a test keeps them equal), then `pnpm gen:pwa-assets` makes the
PNG and ICO icons. Commit all of them.
