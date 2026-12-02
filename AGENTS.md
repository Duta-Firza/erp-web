# Agent Rules — erp-web

This repository is the web app and PWA of the Duta Firza Group ERP. It is normally checked out as the
`erp-web/` submodule of the superproject [Duta-Firza/erp](https://github.com/Duta-Firza/erp).

**Read the superproject `AGENTS.md` first** (`../AGENTS.md` locally, or
[on GitHub](https://github.com/Duta-Firza/erp/blob/main/AGENTS.md)). Its rules apply here and win on
conflicts. Docs, specs, ADRs, progress and devlogs live in the superproject only.

## Status

Web skeleton (FND-06) and design foundation (FND-08) in place: Vite, React, TypeScript, TanStack Router
and Query, Tailwind CSS 4 with shadcn/ui, i18next (`id`/`en`), the PWA, design tokens with light and dark
themes, the responsive app shell and the core components, Biome, Vitest with MSW, and Playwright at 360,
768 and 1280 px (with an axe accessibility scan). CI (FND-09) runs all of these on every pull request;
merge only when it is green. The typed API client is generated with orval from `openapi/openapi.json`
(FND-07): run `pnpm gen:api` after API changes and never edit `src/api/generated/`. Commands, layout, CI,
the API client and the design system are in [README.md](README.md).

Before you push, run `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm build` and `pnpm test:e2e`.
When you add a route, add it to `e2e/routes.ts` so the responsive check covers it.

## Stack

| Concern | Choice |
|---|---|
| Build | Vite, TypeScript (strict) |
| UI | React, Tailwind CSS 4, shadcn/ui, lucide icons |
| Routing | TanStack Router (file-based) |
| Server state | TanStack Query with orval-generated hooks |
| Forms | react-hook-form + zod |
| i18n | i18next (`id` default, `en`) |
| PWA | vite-plugin-pwa (Workbox) |
| Tests | Vitest, Testing Library, MSW, Playwright |
| Lint/format | Biome |
| Package manager | pnpm |

## Frontend rules

1. **Mobile-first, app-like.** Follow the superproject's `docs/03-design/`: bottom tab bar on mobile,
   card lists instead of tables, bottom sheets instead of centered modals, sticky primary actions,
   safe areas, and touch targets of at least 44 px.
2. **No horizontal overflow** at any width. Playwright checks every route at 360, 768 and 1280 px.
3. **Use the design system.** Reuse the shared components in `src/components/`. Add a new pattern to the
   component inventory before using it.
4. **API types are generated.** Never hand-write API types. Regenerate with `pnpm gen:api`, which reads
   erp-api's `origin/main`. Never edit generated files.
5. **Tenant context comes from the URL.** Company-scoped routes live under `$company`, and the fetch
   wrapper adds `X-Company-Id`.
6. **Text.** All user-facing text goes through i18n, with both `id` and `en` provided.
7. **States.** Every screen handles loading, empty, error, offline and no-permission states.
8. **Code hygiene.** No `any`, and the code must pass Biome.

## Commits

Use Conventional Commits with **no AI attribution**. The rule is enforced by `.githooks/commit-msg`. Run
`scripts/install-hooks.sh` from the superproject, or `git config core.hooksPath .githooks`.
