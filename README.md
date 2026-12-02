# erp-web

Web app and PWA for the Duta Firza Group ERP.

This repository is a submodule of the superproject [Duta-Firza/erp](https://github.com/Duta-Firza/erp).
The superproject holds all documentation, specs, the roadmap and the progress board. Clone the
superproject, not this repo alone:

```bash
git clone --recurse-submodules https://github.com/Duta-Firza/erp.git
```

**Status:** web skeleton (FND-06). The design foundation and app shell arrive in FND-08.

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
them.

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

## PWA

The app is installable (manifest, icons) and precaches the app shell with Workbox. Unknown navigations
fall back to `index.html`, but `/api/*` is never served from the service worker. Updates use the
"prompt" strategy: a new version waits until the user accepts it, so a reload never interrupts a form.
The icons are generated from a placeholder mark until the owner supplies a logo.
