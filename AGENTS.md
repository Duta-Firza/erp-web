# Agent Rules — erp-web

This repository is the web app and PWA of the Duta Firza Group ERP. It is normally checked out as the
`erp-web/` submodule of the superproject [Duta-Firza/erp](https://github.com/Duta-Firza/erp).

**Read the superproject `AGENTS.md` first** (`../AGENTS.md` locally, or
[on GitHub](https://github.com/Duta-Firza/erp/blob/main/AGENTS.md)). Its rules apply here and win on
conflicts. Docs, specs, ADRs, progress and devlogs live in the superproject only.

## Status

Empty skeleton. The React application, its commands and its CI are created in FND-06 to FND-09.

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
4. **API types are generated.** Never hand-write API types. Regenerate from `../erp-api/openapi.json`.
   Never edit generated files.
5. **Tenant context comes from the URL.** Company-scoped routes live under `$company`, and the fetch
   wrapper adds `X-Company-Id`.
6. **Text.** All user-facing text goes through i18n, with both `id` and `en` provided.
7. **States.** Every screen handles loading, empty, error, offline and no-permission states.
8. **Code hygiene.** No `any`, and the code must pass Biome.

## Commits

Use Conventional Commits with **no AI attribution**. The rule is enforced by `.githooks/commit-msg`. Run
`scripts/install-hooks.sh` from the superproject, or `git config core.hooksPath .githooks`.
