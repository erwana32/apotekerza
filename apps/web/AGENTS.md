# Frontend (`apps/web`)

React + TypeScript, Vite SPA, Tailwind + shadcn/ui. General rules are in the root `AGENTS.md`. This file covers frontend specifics only.

## Layout

```
src/
  app/                  bootstrap, providers, root router, layouts (BaseLayout, PosLayout)
  features/<module>/<resource>/
    pages/              <Resource><Action>Page.tsx
    components/         <Name>.tsx (Table, Form, FormModal, ...)
    hooks/              use<Thing>.ts  (wraps TanStack Query)
    schemas/            <thing>FormSchema.ts (zod)
  features/<module>/routes.tsx   one route tree per module
  shared/               cross-module components and utilities
  paths.ts              nested PATHS object
```

## Rules

- **The API is reached only through `packages/api-client`** (generated, never edited). Do not hand-write `fetch` calls to endpoints.
- **Routes:** `/<module>/<resource-plural-kebab>`, add `/new`, detail `/:<entity>Id`, edit `/:<entity>Id/edit`. Never `create`/`add`, never `:id`. Paths come only from `PATHS` (e.g. `PATHS.inventory.products.detail(id)`), never as string literals in components.
- **Permission per route:** every route declares `permission: '<module>.<resource>.<action>'`. The route guard and the menu read it. Hiding a button in the UI is not security: the backend always checks too.
- **One `routes.tsx` per module.** There are no per-role route files: roles are access groups the Administrator can change.
- **Screen pattern (ADR-0010):** every resource has a list view (search, filters, grouping, CSV export, print) and a form view; documents also show their history. No kanban views.
- **Forms:** `react-hook-form` + `zod`. Schemas live in `schemas/`. Validation messages are in Indonesian.
- **Server data:** TanStack Query. Query keys come from one function per resource (`productKeys.list(params)`), never scattered literals.
- **API client:** one instance in `shared/apiClient.ts`, built from `packages/api-client` with `credentials: "include"` (the session cookie). A non-2xx response is thrown as a typed `ApiError` carrying the backend `code`; call sites never inspect `response.ok` or parse the error body.
- **Dev proxy:** Vite forwards `/api` to `http://localhost` (Caddy from `make dev-up`, port 80, which proxies to the backend), so the SPA and the API share one origin in development exactly as in a deployment. `VITE_API_PROXY_TARGET` overrides the target, e.g. `http://127.0.0.1:8080` when the backend runs directly on the host.
- **Brand assets:** `/brand/logo.svg` is a build-time copy of `source/logo.svg` (`scripts/copy-brand.mjs`, run by `predev`/`prebuild`). Never draw, recolour, or re-export the mark; the component sets the accessible name "Apotek Erza" because the SVG's own title is not the company name (`docs/branding.md`).
- **UI language:** all user-visible text is Indonesian. Numbers, money decimal strings, and dates (Asia/Jakarta) are formatted through `shared/format`; never format by hand. Backend error codes are mapped to Indonesian messages in one place (`shared/errorMessages`).
- **Styling:** Tailwind + shadcn/ui. Brand colours come from the `@theme` tokens in `src/index.css`; text and buttons use `brand-blue-dark`, never `brand-blue` (2.30:1 on white, below AA — `docs/branding.md`).
- **POS** (`/pos`) uses the full-screen touch-friendly `PosLayout` and a keyboard-type barcode scanner. Receipts and drug labels are printed with browser print CSS (58/80 mm paper, label stickers), not a local print agent.
- **Tests:** Vitest for logic and components (`<name>.test.tsx` next to the file), Playwright for critical paths (login, POS sale, journal posting). Vitest runs two projects: `*.test.tsx` in jsdom (with `vitest.setup.ts`, which registers jest-dom and unmounts after each test) and every other `*.test.ts` in node.

## Naming

See `docs/conventions/naming.md`. Pages end with `Page.tsx`, hooks start with `use`, tests are `<name>.test.ts(x)`. `make check-naming` enforces it.

## Do not

- Edit `packages/api-client/src/generated/**`.
- Write route paths as string literals in components.
- Compute business values (tax, totals, stock) in the frontend as the source of truth: the server computes, the frontend displays (a preview is fine, the final value comes from the server).
- Store patient data in `localStorage` or logs.
