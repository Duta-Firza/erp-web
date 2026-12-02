# erp-web

Web app and PWA for the Duta Firza Group ERP.

This repository is a submodule of the superproject [Duta-Firza/erp](https://github.com/Duta-Firza/erp).
The superproject holds all documentation, specs, the roadmap and the progress board. Clone the
superproject, not this repo alone:

```bash
git clone --recurse-submodules https://github.com/Duta-Firza/erp.git
```

**Status:** web skeleton (FND-06), design foundation with the responsive app shell (FND-08) and CI
(FND-09). The generated API client (FND-07) comes next.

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

## Scripts

| Script | What it does |
|---|---|
| `pnpm dev` | Dev server on port 5173 (strict), with the `/api` proxy |
| `pnpm build` | Typecheck, then production build into `dist/` (includes the service worker) |
| `pnpm preview` | Serves `dist/` on port 4173, with the same `/api` proxy |
| `pnpm lint` | Biome lint and format check (`pnpm lint:fix` applies safe fixes) |
| `pnpm format` | Biome format, writing changes |
| `pnpm typecheck` | `tsc -b` over the app, tests and config projects |
| `pnpm test` | Unit and component tests (Vitest, jsdom, MSW) |
| `pnpm test:e2e` | Builds, serves the build and runs Playwright at 360, 768 and 1280 px |
| `pnpm gen:pwa-assets` | Regenerates the PWA icons in `public/` from `public/favicon.svg` |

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
e2e/              # Playwright specs; routes.ts lists every route for the responsive check
```

## Conventions

- **Routes.** Add a file under `src/routes/`. The Vite plugin regenerates `src/routeTree.gen.ts`
  during `pnpm dev` and `pnpm build`. Commit it. Add the route to `e2e/routes.ts`.
- **Text.** Every user-facing string goes through i18next, with both `id` and `en`. The Indonesian
  tone is formal ("Anda"). Keys are typed, and a test fails when `id` and `en` have different keys.
- **UI primitives.** Add shadcn components with `pnpm dlx shadcn@latest add <name>`, then run
  `pnpm lint:fix`.
- **Responsive.** No horizontal scrolling at any width. `e2e/responsive.spec.ts` checks every route in
  `e2e/routes.ts` at the three widths and saves screenshots to `test-results/screenshots/`.

## CI

`.github/workflows/ci.yml` runs on every pull request and on pushes to `main`: `pnpm install
--frozen-lockfile`, `biome ci`, typecheck, unit tests, build, a check that `src/routeTree.gen.ts` is
committed, the Playwright suite (Chromium, three widths) and `pnpm audit --prod --audit-level high`.
On failure the Playwright report is uploaded as the `playwright-report` artifact; on success the
screenshots are uploaded as `screenshots`, ready for the PR description. A PR merges only when CI is
green. Dependabot proposes npm updates weekly (minor and patch grouped) and GitHub Actions updates
monthly.

## Design system

The rules live in the superproject's `docs/03-design/`. In this repo:

- **Tokens** are CSS variables in `src/index.css` (light in `:root`, dark in `.dark`), mapped to Tailwind
  utilities with `@theme`. Use `bg-primary`, `text-muted-foreground`, `bg-success/12` and so on, never
  raw palette colors.
- **Theme**: light, dark or system (`src/app/theme/`). `public/theme-init.js` applies the saved theme
  before the first paint; keep it in step with `src/app/theme/theme.ts` (a test runs it).
- **App shell** (`src/components/shell/`): top app bar and bottom tab bar on mobile, icon rail on tablet,
  grouped sidebar on desktop. Navigation items are in `src/app/navigation.ts`.
- **Components** (`src/components/`): PageHeader, List/ListItem, StatCard, StatusBadge, FormField,
  StickyActionBar, ResponsiveDialog, ConfirmSheet, EmptyState, ErrorState, OfflineBanner,
  SegmentedControl, and the shadcn primitives in `ui/`.
- **Gallery**: `/dev/components` shows every component. It is linked from the More page when enabled.

## PWA

The app is installable (manifest, icons) and precaches the app shell with Workbox, including the Latin
subsets of the self-hosted Inter font. Unknown navigations fall back to `index.html`, but `/api/*` is
never served from the service worker. Updates use the "prompt" strategy: when a new version is
waiting, a toast offers "Muat ulang" (reload), and until then the current version keeps running, so a
reload never interrupts a form.
The icons are generated from a placeholder mark until the owner supplies a logo.
