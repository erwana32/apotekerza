# Start setup: phased prompts

Copy-paste prompts for building apotekerza with an AI coding tool, one phase and one vertical slice at a time. The code is written in this repository, which also holds the rules the AI must follow (`AGENTS.md`, `docs/`, `.opencode/skills/`). The AI tool is OpenCode (ADR-0008) and its working directory must be this repository. The app should work like Odoo (`docs/architecture.md`, section 1). For a hands-on tour of the repository (install, run, test, Docker, call the API) read `source/learn.md`.

## How to use

1. Work **one prompt at a time**, in order. Each prompt is one reviewable slice.
2. Start every new chat session with the **Session preamble** below, then paste the prompt.
3. Make the AI **plan first and work step by step** (teaching mode, see `AGENTS.md`). It announces each step, proposes designs (tables, endpoints, rules) before writing them, waits for your OK, and explains afterwards. Say **"batch mode"** to let it do several steps at once, and **"teaching mode"** to go back.
4. One branch per slice: `<type>/<short-description>`, for example `feat/inventory-batches` (`docs/conventions/naming.md`, section 6). Merge only when `make check` is green.
5. After each slice run the **Review prompt**, fix findings, then commit yourself. The AI never pushes and always asks before committing.
6. If the AI breaks a hard rule from `AGENTS.md`, stop it and paste the **Drift prompt**.
7. **Before each phase, write its PRD** in `docs/prd/phase-<N>-<name>.md` (goal, scope, screens, rules, acceptance criteria). The project is built step by step, so detail each phase when you reach it. The AI reads the PRD first; where it disagrees with a module doc, the PRD wins and the AI updates the module doc.
8. **ADRs describe the current decision.** When you change a decision, the AI edits that ADR and adds a dated line to its Change log (no chain of superseded ADRs). It creates a new ADR only for a new topic.
9. Replace `<...>` placeholders before pasting. Items marked **Decision** are yours to make first.
10. **Documents are part of every slice.** The AI applies the table "Keeping documents current" in `docs/README.md`, lists the documents it updated after each step, and `make check` runs `make check-docs`. Before opening the PR run `make check-docs-diff`.

OpenCode reads `AGENTS.md` automatically; the preamble below makes it read the rest.

## Recurring prompts

### Session preamble (paste at the start of every session)

```text
You are working in the apotekerza repository (a staged ERP for an Indonesian pharmacy).
Before doing anything, read in this order: AGENTS.md, the PRD of the current phase in docs/prd/ if it exists (it overrides provisional assumptions in the module docs; report any difference you find), the nested AGENTS.md of every folder you will touch, docs/architecture.md, docs/conventions/naming.md, docs/glossary.md, and docs/modules/<module>.md for every module involved. Follow every hard rule in AGENTS.md. The app works like Odoo: one schema with module-prefixed tables and free SQL across modules (ADR-0001), documents with draft/confirmed/posted/cancelled statuses, server-assigned numbers, list and form views, and per-document history (ADR-0010).
Rules of engagement:
- Teaching mode (see AGENTS.md): plan first, then work one small step at a time. Before each step say what you will build, why, and the alternatives with your recommendation, and wait for my OK. For any table, endpoint, or posting rule, propose the design first (columns and types, constraints, indexes, relations; or path, request, response, permission, errors; or a worked example) and wait for approval. After each step explain what you built, how to verify it, and what comes next. Never run several steps on one OK.
- Work in one vertical slice. Do not touch modules outside the slice.
- Spec-first: change api/openapi.yaml, run make gen, then write code. Never edit generated code or existing migrations.
- Database objects follow docs/conventions/naming.md section 2: table names, and explicit names for every constraint, index, trigger, and function (Go code may match them); status as text + CHECK, never an ENUM; one schema, no search_path.
- Run Docker only through make (make dev-up, make dc ENV=dev|stg|prod CMD="..."); never docker compose down -v, never read or print a real .env file.
- Update the documents of every change in the same change, using the table in docs/README.md ("Keeping documents current"), and list them after each step. For an architecture decision use the write-adr skill: edit the existing ADR if one covers the topic (add a Change log line), otherwise create the next ADR.
- Run make check (it includes make check-docs) at the end, and make check-docs-diff before the PR, and report the real output. Say plainly what you did not run or could not verify. Do not git push. Ask before git commit.
- If something in the docs is ambiguous or an assumption needs APJ confirmation, ask me instead of guessing.
```

### Explain prompt (any time you want to learn more)

```text
Explain what you just built in plain words: the purpose, how the pieces connect (module, layer, files), why you chose this design over the alternatives, and what could go wrong. Then show me the command to run and what output to expect. Do not change anything.
```

### Review prompt (after every slice)

```text
Use the reviewer agent (skill review-change) to review the current diff against AGENTS.md, the nested AGENTS.md files, and docs/modules/<module>.md. Report findings most severe first with path:line, the rule broken, and the consequence. Separate hard-rule violations, confident bugs, and suggestions. Do not edit anything.
```

### Fix review findings

```text
Fix the findings below one at a time. For each: write or adjust a failing test first when it is a bug, make the minimal change, and re-run make check. Do not widen scope.
<paste findings>
```

### Drift prompt (when the AI breaks a rule)

```text
Stop. Your last change broke this rule: <quote the rule from AGENTS.md or the docs>. Revert that part, redo it correctly, and tell me what you changed. Then run make check-naming and make check.
```

### Docs sync prompt

```text
Compare the code in <module> with docs/modules/<module>.md. List every difference (behaviour, permissions, error codes, invariants, deferred items). Do not guess which side is right: report differences and propose the doc edit or code fix for each, then wait for my decision.
```

### ADR prompt

```text
We decided: <decision>. Use the write-adr skill to create the next ADR in docs/adr/. Reference it from docs/architecture.md and the affected module doc. If it changes a hard rule, update AGENTS.md in the same change.
```

### Bug prompt

```text
Bug: <what happens, what should happen>. First write a failing test that reproduces it (integration test with a real PostgreSQL if it involves stock, journals, or sales). Then fix it with the smallest change, re-run the test and make check. Do not refactor unrelated code.
```

---

## Progress

| Phase | Status |
|---|---|
| 0. Repository bootstrap (0.1–0.6) | Done. Merged on `main`. Technology choices are in ADR-0009 |
| 1. Foundation | Done (exit criteria met on 2026-12-30; the release `v0.1.0` follows). **1.1** shared building blocks: done (PR #2). **1.2** identity backend: done (PR #3 data layer; PR #5 `app/` and `httpapi/` layers, argon2id, cookie sessions, 13 endpoints, permission guard from the spec, `cmd/createadmin`; hardening in `fix/identity-hardening`: createadmin in the image, last-Administrator protection, login timing, session error handling). Open decisions are in `docs/modules/identity.md` ("Known limitations"). **1.2b** password change and reset (backend): done (PR #12). **1.3a** web setup: done (PR #9). **1.3b** app shell and login: done (PR #10). CSV export fix: done (PR #11). **1.3c** identity screens: done (PR #14). **1.4** masterdata backend: done (PR #18). **1.5** masterdata screens: done (PR #23; the browser walk-through is still to be done by the developer, see `source/learn.md`). **1.6** shell and design migration (sidebar, tokens, Inter, dashboard cards): done (PR #25 the migration; PR #26 the UI polish after the developer's review: compact density, list toolbar and pager, headers, number fields, view mode, short history, account menu in the top bar, own password as a dialog; `docs/design-system.md` and its change log describe the result). **1.7** product categories and units (two masters, backend and frontend; decided 2026-12-02; runs after 1.6): done (PR #29; the browser walk-through is still to be done by the developer, see `source/learn.md`). **1.8** warehouses and racks (two masters, backend and frontend; decided 2026-12-02; runs after 1.7): done (PR #31, completed by PR #32 which added the files PR #31 missed; the browser walk-through is still to be done by the developer, see `source/learn.md`). The migration (`20261205100000_masterdata_add_warehouses_and_racks.sql`) is written and approved but not yet applied to any database. The Gudang screen has name, kepala gudang, active; Rak has name and active only (no warehouse column); both reuse the shared `MasterDialog`. The product rack picker uses `rackId` from the rack master, and `ListProducts` gains a `rackId` filter shown only with `ms.rack.read`. **1.9** versioning and release gate (one app-wide version by git tag, changelog, `make release-check`; decided 2026-12-02; runs after 1.8): done (PR #34). The developer tags `v0.1.0` after 1.9 is merged and the Phase 1 exit criteria pass |
| 2. Walking skeleton | In progress. **2.1** finance minimal (chart of accounts, journals, `PostJournal`, `ReverseJournal`): done (PR #46). **2.2** inventory minimal (stock per batch, FEFO, `Receive`, `ReserveAndIssue`, their journals): done (PR #48). **2.3** goods receipt: done (PR #50). **2.4** POS sale (minimal): done (PR #53). **2.7** cancel a goods receipt: done (PR #52; added 2027-01-01, run before 2.4 to 2.6). |
| 3–8 | Not started |

Prompts were reviewed against the repository on 2026-11-30. Update this table when a phase or prompt is finished, and close the phase as `docs/README.md` ("Closing a phase") says: `source/learn.md` and the module documents are brought up to date in the last change of the phase, before the pull request. Current decisions live in `docs/adr/` (0001 modular monolith with one schema, Odoo style; 0004 append-only ledger; 0005 stock per batch and FEFO; 0008 OpenCode and rules; 0009 Phase 0 technology; 0010 Odoo-style documents, screens, history).

## Where the code lives

**Decided: the code is written in this repository** (`apotekerza`), alongside the rule kit (`AGENTS.md`, `docs/`, `.opencode/`, `opencode.json`, `Makefile`, `scripts/`, `source/`). The AI reads its rules from the working directory, so run every prompt below with this repository as the working directory. Docs and code then change together in one place.

---

## Phase 0: Repository bootstrap

**Status: done.** The prompts below are kept for reference, for example when starting another project from this kit. Added later, outside these prompts: the dev, staging, and production environments (`make dev-up`, `make stg-up`, `make prod-up`, `make dc`, env templates in `deploy/`) and `.dockerignore`; see `deploy/AGENTS.md`.

**Goal:** an empty but fully wired skeleton where `make check` passes and the stack runs locally. No business logic.

**Decisions first:** Go module path (e.g. `github.com/<account>/apotekerza`), git hosting, HTTP router (stdlib `net/http` or a small router), logger (`slog`), decimal library for Go, which JS test and lint tools. Record non-obvious choices in an ADR.

**Prompt 0.1: repo and workspaces**

```text
Initialise the repository structure described in AGENTS.md and docs/architecture.md; do not create business modules yet.
- git init (do not commit), keep the existing files.
- apps/backend: go.mod with module path <GO_MODULE_PATH>, the Go version you pin (1.26 now; keep deploy/Dockerfile.backend on the same version), internal/platform/ placeholder packages.
- pnpm workspace at the root: apps/web (Vite + React + TypeScript + Tailwind + shadcn/ui) and packages/api-client (generated client, with a generate script).
- Keep the skeleton minimal. The root Makefile expects these names: package scripts `lint` and `test` in apps/web, a `generate` script in packages/api-client, and `go generate ./...` directives in apps/backend. Make the code match the Makefile, or fix the Makefile if it is wrong, and make sure make lint and make test work.
Plan first, then wait for my OK.
```

**Prompt 0.2: backend platform skeleton**

```text
Create apps/backend/internal/platform with: config from environment variables, structured JSON logging (slog) with a request ID middleware, a pgx connection pool, an HTTP server with graceful shutdown, a transaction helper (WithTx) used by services, and goose migration running at startup or via a command (as a separate step per deploy/AGENTS.md). Add a health endpoint. Follow the naming rules (role prefixes) and apps/backend/AGENTS.md. Add unit tests and one integration test using testcontainers PostgreSQL.
```

**Prompt 0.3: OpenAPI skeleton and code generation**

```text
Create api/openapi.yaml with the conventions from api/AGENTS.md: the shared Error shape, paging parameters (limit, cursor), decimal-string types for money and quantity, the x-permission extension, and one operation GetHealth. Wire oapi-codegen (strict server) into apps/backend and openapi-typescript + openapi-fetch into packages/api-client so make gen works and make gen-check fails when generated code is stale. Generated files must live in store/gen or **/gen/** and packages/api-client/src/generated so opencode.json denies hand edits.
```

**Prompt 0.4: Docker and Caddy**

```text
Create deploy/docker-compose.yml (caddy, backend, postgres with a named volume and healthchecks), deploy/Caddyfile (automatic TLS for the real domain, plain HTTP on localhost for local dev, reverse proxy /api/* to backend, static web build with SPA fallback), Dockerfiles for backend and web, and a local dev setup so make dev-up and make dev-down work. Secrets only via deploy/.env (never committed). Follow deploy/AGENTS.md. Do not remove volumes in any script.
```

**Prompt 0.5: quality gates**

```text
Make make check meaningful on the empty skeleton:
- golangci-lint config including import rules (depguard or equivalent) that enforce the module boundaries from docs/architecture.md (no imports into another module's domain/app/httpapi/store).
- ESLint, TypeScript strict, Vitest, and Playwright set up for apps/web.
- A testcontainers helper in internal/platform/testutil for integration tests.
- scripts/check-naming.sh stays as is; make check must call it.
Report the real output of make check. If it is not green, fix before finishing.
```

**Prompt 0.6: ADR for technology choices**

```text
We chose these technologies in Phase 0: <HTTP router>, <logger>, <decimal library>, <JS test and lint tools>, <Go module path>. Use the write-adr skill to record them as the next ADR in docs/adr/, with the alternatives considered. Reference it from docs/architecture.md.
```

**Exit criteria:** `make check` green; `make dev-up` starts caddy, backend, postgres; `GET /api/v1/health` works through Caddy; generated code is in sync.

---

## Phase 1: Foundation (platform shared code, identity, masterdata)

**Goal:** login, access groups, and the product/contact/unit/tax master data.

**Prompt 1.1: shared building blocks** (done, PR #2)

```text
In internal/platform add: money (decimal wrapper, JSON as decimal string, rounding helpers that make the rounding point explicit), ids (UUIDv7), clock (injectable time), pagination (limit/cursor helpers), and a domain-error to API-error mapper. Every file follows the naming rules. Table-driven unit tests for money (no float anywhere) and pagination. Document nothing in modules yet; update docs/architecture.md only if a decision changed.
```

**Prompt 1.2: identity backend** (done, PRs #3, #5, #6; the endpoints are users create/read/update with deactivation instead of delete, so "CRUD" below means that)

```text
Implement module identity per docs/modules/identity.md and docs/adr/0007-access-groups-permissions.md.
- Migration for the identity tables (prefix id_, one shared schema, ADR-0001). Scope is company_id only: id_users and id_audit_log carry company_id; id_access_groups is global (no company_id, unique name); id_group_permissions, id_user_groups, and id_sessions carry no scope column; username is unique across the installation; the Administrator seed needs no company id: users, access_groups, group_permissions, user_groups, sessions, and an append-only audit_log (block UPDATE/DELETE with a trigger); the audit_log is also the source of the per-document history (ADR-0010).
- argon2id password hashing, cookie sessions (HttpOnly, Secure, SameSite).
- Permission registry built from every x-permission in api/openapi.yaml; seed the built-in group "Administrator" with all permissions.
- Endpoints (spec first): login, logout, me, users CRUD, access groups CRUD, list permissions, read audit log.
- Middleware that enforces x-permission on every operation; module.go exposes Authenticate, CurrentUser, HasPermission, RecordAudit.
- Unit and integration tests, including: a user with two groups gets the union of permissions; an endpoint without permission returns PERMISSION_DENIED; audit rows cannot be updated.
Update docs/modules/identity.md.
```

**Decisions for the web slices (settled 2026-11-30, change them before you start if you disagree):**

1. **Dev server and the API.** `vite.config.ts` has no proxy and the backend port is not published. Run `make dev-up`, then `pnpm dev` proxies `/api` to `http://localhost` (Caddy, which forwards to the backend). The session cookie is `Secure`: use Chrome (Safari does not send it over `http://localhost`).
2. **Component tests need a DOM.** Vitest runs in `jsdom` for `*.test.tsx` with Testing Library; pure-logic tests stay in `node`.
3. **CSV export and print are part of every list view** (ADR-0010, `apps/web/AGENTS.md`), so they are built once as shared components in 1.3b. The shared export covers the **rows currently loaded** (with proper CSV escaping and a UTF-8 BOM for Excel). Exporting a full result set larger than one page is a server-side concern, decided in Prompt 3.1.
4. **Filters.** The API supports only `search` and a cursor. Search goes to the server; other filters (for example active/inactive) are applied to the loaded rows in the browser. A new server filter means spec first, then `make gen`.
5. **End-to-end test.** One Playwright test runs against the real dev stack (`make dev-up`) with an Administrator created beforehand by `createadmin`; the credentials come from `E2E_USERNAME` and `E2E_PASSWORD` in the environment (never committed), and the test skips with a clear message when the stack is not reachable.
6. **Password management.** The API has no change or reset password operation yet. Build Prompt 1.2b before 1.3c, or accept that users cannot change their password until it exists.
7. **Split.** Phase 1.3 is three reviewable slices (1.3a, 1.3b, 1.3c), each with its own branch and PR.

**Prompt 1.2b: identity password change and reset (backend, small)**

```text
Add two operations to module identity, spec first (api/openapi.yaml, then make gen):
- ChangeOwnPassword (POST /api/v1/id/me/password, permission id.session.write): body currentPassword and newPassword; verify the current password with the same constant-work rule as login; on success revoke the user's other sessions and keep the current one.
- ResetUserPassword (POST /api/v1/id/users/{userId}/password, permission id.user.write): body newPassword; revoke every session of that user.
Both enforce the existing minimum length, hash with argon2id, write an audit event (action update, entity user, changes name the field only, never the password), and return 204. Reuse existing permissions, so no new seed migration is needed (if you add a permission, grant it to Administrator in a migration). Tests: wrong current password is INVALID_CREDENTIALS; the old password stops working and the new one works; other sessions are revoked; a user without id.user.write cannot reset; audit rows contain no password. Update docs/modules/identity.md (endpoint table, behaviour, remove "no password change" from limitations) and source/learn.md only if its commands change.
```

**Prompt 1.3a: web setup**

```text
In apps/web (and the Docker web build) prepare the foundation for the screens; no screens yet.
- Dependencies: react-router-dom, @tanstack/react-query, react-hook-form with zod and @hookform/resolvers, lucide-react, class-variance-authority, @radix-ui/react-slot, and Vitest tooling (@testing-library/react, user-event, jest-dom, jsdom). Pin versions like the existing ones. Configure Vitest so *.test.tsx runs in jsdom and other tests in node.
- Brand: a script (apps/web/scripts/copy-brand.mjs, run by predev and prebuild) copies source/logo.svg and source/logo-mark.png into apps/web/public/brand/; that folder is generated and gitignored. Fix the Docker web build, which today does not copy source/ and whose .dockerignore excludes it: Dockerfile.web must copy only those two files, and .dockerignore must keep excluding the rest of source/ (use source/* plus ! exceptions for the two files, and verify with a real docker build). Never redraw or recolour the logo (docs/branding.md).
- Tailwind tokens brand.blue, brand.pink, brand.green from docs/branding.md, plus a darker blue for text and buttons that passes WCAG AA (compute the contrast ratios and record the chosen tokens and ratios in docs/branding.md, replacing the open item).
- shared/format (id-ID numbers, money as decimal strings, dates in Asia/Jakarta display), shared/apiClient (the generated client from packages/api-client, same-origin credentials, one place that turns an API error body into a typed error carrying the backend code), vite proxy for /api (decision 1).
- apps/web/AGENTS.md or docs updated if a rule changes. Tests: format helpers, the error conversion, and one jsdom smoke test proving a component renders.
Run make check and a real docker build of Dockerfile.web; report both outputs.
```

**Prompt 1.3b: app shell, login, route guard**

```text
In apps/web build the app shell per apps/web/AGENTS.md and ADR-0010:
- BaseLayout: the logo (public/brand/logo.svg, accessible name "Apotek Erza", the name as text), a menu built from the route tree and filtered by the signed-in user's permissions, a user menu with logout. One routes.tsx per module and the nested PATHS object; routes follow docs/conventions/naming.md (/identity/users, /identity/users/new, /identity/users/:userId, .../edit).
- Session: load the user with GetMe at startup (TanStack Query); a login page at /login (react-hook-form + zod, Indonesian messages); on SESSION_EXPIRED anywhere, send the user to /login and return them to where they were after login; a clear "tidak punya akses" page for PERMISSION_DENIED. The route guard reads each route's `permission`; hiding UI is not security.
- shared/errorMessages: every backend code in docs/modules/identity.md (INVALID_CREDENTIALS, SESSION_EXPIRED, PERMISSION_DENIED, USER_INACTIVE, USER_NOT_FOUND, ACCESS_GROUP_NOT_FOUND, USERNAME_TAKEN, ACCESS_GROUP_NAME_TAKEN, BUILTIN_GROUP_IMMUTABLE, LAST_ADMINISTRATOR, UNKNOWN_PERMISSION, VALIDATION_FAILED, INTERNAL_ERROR) mapped to an Indonesian message, with a fallback; a test fails when a documented code has no message.
- Shared list-view building blocks for every resource (ADR-0010): a toolbar with search, filters, CSV export of the loaded rows (decision 3), and browser print (print stylesheet), plus a "muat lebih banyak" control for the cursor. Build them once here; 1.3c and every later screen reuse them.
- If Prompt 1.2b is done, add a "ubah kata sandi" page for the signed-in user.
All visible text is Indonesian. Vitest tests: login form validation, the guard redirecting an unauthenticated user, the menu hiding items without permission, the CSV helper (escaping, BOM). Run make check.
```

**Prompt 1.3c: users and access groups screens**

```text
Build the identity screens with the shared list-view blocks from 1.3b, each resource as a list view and a form view (ADR-0010):
- Users: list (server search, client filter active/inactive, CSV export, print), form for create (username lowercase rule, display name, password, groups) and edit (display name, active flag, groups; no password field on edit; deactivate instead of delete; if Prompt 1.2b is done, an Administrator "atur ulang kata sandi" action). Show LAST_ADMINISTRATOR and USERNAME_TAKEN in Indonesian next to the right field or as a banner.
- Access groups: list and form; the Administrator edits permissions of a group as a checklist grouped by module, resource, and action, built from ListPermissions; the built-in Administrator group is read-only with an explanation (BUILTIN_GROUP_IMMUTABLE).
- Each form shows its history (who did what and when) from the audit events filtered by entity and entityId.
- One Playwright test against the real dev stack (decision 5): sign in as the Administrator from E2E_USERNAME/E2E_PASSWORD, create a group with one permission and a user in it, sign in as that user and assert the menu hides what the group does not grant and a direct URL shows the no-access page. The test skips with a clear message when the stack is not reachable, and cleans nothing it cannot (the audit log is append-only), so use unique names.
Vitest tests for the forms and the permission checklist. Run make check and the e2e test, and report both outputs. Update docs/modules/identity.md (screens) and source/learn.md if a documented command or screen changes.
```

**Prompt 1.4: masterdata backend**

```text
Implement module masterdata per docs/modules/masterdata.md.
- Tables ms_*: companies (the pharmacy; one seeded row with a documented fixed default id and empty parent_id, optional parent_id for branches later; ask me for the name, licence number, and APJ name, and use invented placeholders in seeds and tests, never real data; add the foreign key from id_users.company_id to it), contacts (supplier incl. PBF, customer), units and tiered unit conversions (box -> strip -> tablet), tax rules (configurable rate, taxable flag per product), products and their units per the section "Product master detail" of docs/modules/masterdata.md (code/SKU unique per company, name, manufacturer, product_type drug/medical_device/general_goods, drug_class, requires_prescription forced true for controlled classes, tracks_batch, one optional barcode, tax setting, reference_cost_amount and het_amount per smallest unit, min_stock, max_stock, buy_period_days, active_ingredient, dosage_form, category, rack, is_sold, registration_number, indication, notes; units table with conversion_factor and selling_price_amount per unit). Confirm the open points of that section with me before writing SQL (they are marked as reference, not final).
- Patients and doctors are NOT here.
- Name every constraint, index, and trigger per docs/conventions/naming.md section 2; status and closed value sets are text + CHECK.
- Implement the default company id exactly as the section "Default company id" of docs/modules/masterdata.md decides: the constant DefaultCompanyID (0193b7a0-0000-7000-8000-000000000002) in internal/platform/ids; the masterdata migration creates the table, seeds the default company with invented placeholders, inserts a placeholder company row for every company_id already present in id_users or id_audit_log (older environments used random ids; never UPDATE the append-only audit log), and only then adds the foreign keys from id_users.company_id and id_audit_log.company_id; an integration test asserts the seeded row equals DefaultCompanyID. cmd/createadmin: its -company flag becomes optional and defaults to that id, and the command fails with a clear message if the company row does not exist. Update docs/modules/identity.md and source/learn.md (section 10, including the uuidgen example) for the new default.
- Endpoints spec-first with permissions masterdata.*.
- module.go: GetProduct, ListProducts, GetUnitConversion, GetContact, GetCompany, GetTaxRule.
- Tests: unit conversion maths (always smallest unit), deactivating a product never deletes it, SKU unique (case-insensitive), tier factors whole numbers >= 2 and strictly increasing, unit names unique per product, the smallest unit cannot change once the product has stock movements, selling price of the smallest unit cannot exceed het_amount, requires_prescription cannot be false for a controlled drug_class.
Update docs/modules/masterdata.md.
```

**Prompt 1.5: masterdata frontend**

```text
Build the masterdata screens with the shared list-view blocks from Prompt 1.3b (search, filters, CSV export of loaded rows, print) and a form view per ADR-0010 for each resource: product master list and form exactly as the section "Product master detail" of docs/modules/masterdata.md describes (list columns and filters; form sections basic information, product price with the optional margin view, purchase rules, additional information; SKU generator; min_stock and max_stock entered only in the product's smallest unit with the unit name shown next to the field; tiered units; HET and reference cost per smallest unit; status Dijual/Tidak dijual; deferred features shown as disabled with a note), contacts, units, tax rules. This is the product master screen, not the Product List (stock joined with master) which comes in Phase 3. Indonesian UI text, id-ID number formatting, permissions on routes, tests per apps/web/AGENTS.md. Follow docs/design-system.md and docs/branding.md; run make check-design.
```

**Prompt 1.6: shell and design migration** (no new features; run after 1.5 is merged)

*Done (PR #25, then PR #26 after the developer's review). The brief below is the original; where it differs from what was built, `docs/design-system.md` and `docs/branding.md` win. The differences that matter: the selected sidebar item is blue, not green; the user area is the account menu in the top bar, not the bottom left of the sidebar; controls are 32 px; "Kolom" is the table settings icon inside the search box; Dashboard's page is "Ringkasan". Prompts 1.7 to 1.9 build on the built design, not on this text.*

```text
Migrate the web app to the interface rules already decided in docs/branding.md ("Interface tokens", "Font") and docs/design-system.md, without changing any behaviour, route, permission, or API call. Work in small steps and wait for my OK after each.
1. Sidebar and shell (BaseLayout), as revised on 2026-12-02 (docs/branding.md interface rule 3 and docs/design-system.md section 2 win over this line): a light sidebar with the company colours as accents (no coloured stripe along the top edge, the logo as it is, small capital group headings with a chevron, hover brand-pink-tint, the selected item brand-green-tint, bold, with a green bar and aria-current="page"); every menu entry belongs to a group (Dashboard, Identitas, Master Data) and every group opens and closes by itself, so several can be open together; a 72 px icon rail when collapsed, with title tooltips, and the collapse/expand toggle available on every screen; the open groups and the rail are remembered in browser storage wrapped in try/catch, never required to render. Keep the user area (Ubah kata sandi, logout) at the bottom left.
2. Shared UI blocks (shared/ui, shared/list, shared/history): primary button brand-blue-dark with a white label; ghost buttons, tabs, and list options hover brand-pink-tint; selected segments and confirm buttons brand-green-soft; badges and alerts on the tints; cards, table containers, and dialogs rounded-2xl with a 1 px line border and a very light shadow; controls rounded-lg. Colours only from the tokens in src/index.css.
3. Font: bundle Inter as docs/branding.md "Font" decides (npm package @fontsource/inter, weights 400, 600, 700, Latin only, imported once in the app entry; verify the package and file names first and tell me before installing). Add tabular figures to money, quantity, and date columns. Propose one size scale (headings, body, table, caption) and a spacing/density scale; record both in docs/design-system.md after I approve them.
4. Dashboard: build the card kinds of docs/branding.md (growth, hero, mini, transaction summary) and the 6 px load bar as shared blocks with Vitest tests. The Dashboard page shows only what exists today (a welcome and one short note); it has no shortcut menu, because Dashboard is a menu group with its own screens and the sidebar is the only navigation; no invented numbers. Real figures arrive with Phases 2 to 6.
5. Form and list patterns (decided by the developer on 2026-12-02 after reviewing Odoo, the reference system, and two design galleries; docs/design-system.md, section 3, wins over this line): a form that is long gets a toolbar that stays on screen with Batal, Simpan, and an "unsaved changes" note, and its sections become tabs that all stay mounted (a failed save opens the first tab with an error and each tab counts its errors); a wide list shows its everyday columns and offers the rest under a "Kolom" menu, with a header that stays while the rows scroll; controls are 36 px high; deferred features are not drawn as disabled inputs. Apply it to the product form and the product list first (shared blocks Tabs, FormToolbar, ColumnPicker, with tests), then to the other masters (Kontak, Aturan pajak, Pengguna, Grup akses: created/changed on one line, back to the list after saving). Money fields use MoneyInput (Rp, Indonesian format while typing, the plain API string in the form). Below 768 px the sidebar is a top bar with a menu button. The Harga tab has the two-way price calculator of the reference system (price, % margin, % markup), the product type is a Segmented control, "Ubah" is an EditAction, and the product form follows the UX review of 2026-12-02 (docs/design-system.md, form view): three tabs, required marks, switches, view mode for the read-only record, a back link, and selling prices entered only in the price section. The same pattern is applied to every other form (docs/design-system.md, "One pattern for every form") together with FieldHint/FieldError under fields and CreateAction/EditAction/ViewAction for actions.
6. Proof: screenshots of the login page, the Dashboard, a list, and a form, with the sidebar expanded and collapsed, at desktop and phone width. Existing Vitest tests stay green and the Playwright test is not run without my credentials.
Rules: follow docs/design-system.md; run make check-design and make check; update docs/branding.md and docs/design-system.md (status, type and spacing scale, the open items you closed), source/learn.md (what the person now sees in the browser), and list every document you updated after each step.
```

**Prompt 1.7: product categories and units (two masters, backend and frontend)** (run after 1.6 is merged)

*Decided by the developer on 2026-12-02 after checking the reference system (syf01): categories are a small master list and one product can have several of them (for example "OBAT BEBAS" and "FLU & BATUK"); units are a master list too, and the product form picks the main unit and every other unit from it. The reference lets the same unit name exist twice and allows hard delete; apotekerza does neither. Until this prompt is done, Prompt 1.5 keeps `category` as optional free text and `unit_name` as free text per product.*

```text
Replace the free-text product category and the free-text unit name by two master lists. Teaching mode: one step at a time, wait for my OK after each, and list every document you updated after each step.

Decisions already taken (do not reopen):
- Category = a name and an active flag, nothing else (no tree, no colour, no code). A product has zero or more categories.
- Unit = a name and an active flag, nothing else. The product's smallest unit and every tiered unit are chosen from this master. The conversion factor and the selling price stay on the product's unit row, exactly as docs/modules/masterdata.md decides.
- For both: name unique per company, case-insensitive, trimmed, 1 to 60 characters; deactivate instead of delete; an inactive entry cannot be newly assigned to a product, but products that already have it keep it and still show it.
- Categories are NOT seeded. Units ARE seeded with a curated starter list, one row per company, without duplicates: Ampul, Blister, Botol, Box, Buah, Bungkus, Dus, Kaplet, Kapsul, Lembar, Lusin, Pcs, Pot, Renteng, Sachet, Strip, Supp, Tablet, Tube, Vial. Propose any change to this list in Step 1; I approve the final list.
- Both create forms keep the reference hint: "make sure it is not registered yet". The server rejects a duplicate name anyway.
- A quick-add "+" next to the category, the main unit, and each tiered unit select on the product form opens the same one-field dialog as the master screen; it is shown only when the user has the write permission of that master, and the new entry is selected after saving.

Step 1 - docs only: update docs/modules/masterdata.md (data model, operations, permissions, error codes, screens, seed list; replace the free-text `category` decision and the free-text unit name by these, dated), docs/glossary.md ("Kategori produk", "Satuan"), docs/branding.md and docs/design-system.md only if a UI rule changes (the quick-add dialog is a shared block: add it to the components table). Report the open points you want me to confirm (at least: the maximum number of categories per product, suggest 5; whether the product dropdowns need ms.category.read and ms.unit.read or the product permissions are enough; whether ListProducts gets a categoryId filter, suggest yes; how the existing unit rows migrate, see Step 2).
Step 2 - migration (naming per docs/conventions/naming.md section 2): tables ms_product_categories and ms_units (company_id, name, is_active, the audit columns the other masterdata tables have, unique index on company_id + lower(name)); a link table between products and categories (composite primary key, foreign keys, index on category_id); ms_product_units gets unit_id (foreign key to ms_units, ON DELETE RESTRICT) and its unique index per product moves from lower(unit_name) to unit_id. Seed the starter units for every company row that exists. In the same migration copy every distinct trimmed value (case-insensitive, keep the first spelling seen) of ms_products.category into categories and link it, copy every distinct ms_product_units.unit_name that is not already in the starter list into ms_units for its company, set unit_id on every unit row, and then drop ms_products.category and ms_product_units.unit_name (and the constraints that referred to it). Grant ms.category.read|write and ms.unit.read|write to the Administrator group the way migration 20261201125000 did for the others. Show me the SQL before running it; never run docker compose down -v.
Step 3 - OpenAPI (spec first, then make gen): for each master the operations List (search, isActive filter, cursor), Create, Get, Update (rename and active flag); in the product schemas remove the string `category`, add categoryIds (write) and categories as a list of id and name (read); in the product unit schemas replace the unit name string by unitId (write) and unitId plus unitName (read); if confirmed in Step 1, add the categoryId filter to ListProducts. Error codes: PRODUCT_CATEGORY_NAME_TAKEN (409), PRODUCT_CATEGORY_NOT_FOUND (404), PRODUCT_CATEGORY_INACTIVE (422), PRODUCT_CATEGORY_LIMIT_EXCEEDED (422, only if a limit is confirmed), UNIT_NAME_TAKEN (409, the master), UNIT_NOT_FOUND (404), UNIT_INACTIVE (422); UNIT_NAME_DUPLICATE (two rows of one product use the same unit) keeps its meaning. Audit entity strings product_category and unit; the product history shows category changes and unit changes by unit name.
Step 4 - backend (domain, app, httpapi, store): product create and update replace the full set of categories in one transaction; unit rows reference unit ids; unknown ids and entries of another company are NOT_FOUND; GetProduct and GetUnitConversion in module.go keep returning unit names (joined) so other modules do not change, and GetProduct also returns the categories (ids and names). Every rule of Prompt 1.4 still holds and its tests are kept or adapted, never deleted: smallest unit required and unique, factors whole and strictly increasing, the smallest unit locked once the product has stock movements (a change of unit_id counts as a change), HET versus unit price. New tests: unique name case-insensitive for both masters, rename keeps the links and the product history shows the new name, an inactive entry cannot be assigned but stays on existing products, replacing the category set, the data copy of Step 2 on a database that already has free-text values (including two spellings of one unit), permission guards.
Step 5 - web, the two master screens: routes /masterdata/product-categories and /masterdata/units (check docs/conventions/naming.md), menu labels "Kategori produk" and "Satuan" in the Master data group; each with only the list route (no /new and no /:id/edit): a list view (search, active filter, CSV export of loaded rows, print) and a create/edit dialog, as in the reference system and as docs/design-system.md, section 3 ("Small masters"), decides. The dialog has one field (name), the active switch in edit mode only, the hint "make sure it is not registered yet" as a FieldHint, the duplicate-name error under the field, the latest 5 history entries under the fields in edit mode, and Indonesian messages for every new error code; the list has an empty state that says how to create the first entry. Without the write permission there is no create button and the row action is "Lihat", which opens the same dialog as values (DataList) with "Tutup". Share one implementation for both (a second copy of the same block is a defect): the dialog is the shared block (`MasterDialog` or similar), the quick-add "+" of the product form reuses it, and Prompt 1.8 reuses it again. Tests per apps/web/AGENTS.md.
Step 6 - web, product form and list: in "Informasi tambahan" replace the free-text category by a multi-select with chips (accessible name, each chip removable by keyboard); the main unit and every tiered unit become selects of the unit master, with the quick-add "+"; offer only active entries plus the ones the product already has; when a list is empty and the user may write it, show a short hint with a link to create the first entry; show categories in the read-only detail; add the category filter to the product list if confirmed. The SKU generator and every unit rule of Prompt 1.5 keep working (the generator reads the product name only). Update the form tests and the CSV export of the product list.
Step 7 - close: update source/learn.md (what the person now sees; curl examples for the new operations marked "not yet run" until verified), mark 1.7 in the Progress table of source/start-setup.md with the real PR number, run make check-design and make check. I verify the screens in the browser myself.
Rules: follow AGENTS.md and apps/web/AGENTS.md; no colour literals; money and counts stay decimal strings or integers as before; do not touch any other product field and do not touch the rack field (Prompt 1.8 does). Screens follow docs/design-system.md, section 10 (the checklist for a new screen): shared blocks only, the list pattern with the pager, the form pattern with FormToolbar, a record without the write permission shown as values (view mode or a data card; NOT disabled inputs), every mutation wrapped in unwrap, every audited field labelled in shared/history/historyFormat.ts, and pnpm exec tsc -b run before you say it is done.
```

**Prompt 1.8: warehouses and racks (two masters, backend and frontend)** (run after 1.7 is merged)

*Decided by the developer on 2026-12-02 after checking the reference system (syf01): a warehouse has a name and a head (kepala gudang); a rack is chosen from a master list, one rack per product, and the reference shows it as "Gudang Utama - Rak 1". The developer decided both are needed. *Decided by the developer on 2026-12-03 after looking at the reference screens again: in the reference a rack is only a name (the "Gudang Utama - " in "Gudang Utama - Rak 1" is typed by hand), so in apotekerza a rack has **no relation to a warehouse** at all.* Until this prompt is done, Prompt 1.5 keeps `rack` as optional free text. Stock locations (stock per warehouse) are NOT part of this prompt: they belong to the inventory ledger, see Step 1.*

```text
Add the warehouse master and the rack master, and replace the free-text product rack by a rack chosen from the master. Teaching mode: one step at a time, wait for my OK after each, and list every document you updated after each step. Reuse the master-screen block and the quick-add dialog built in Prompt 1.7; a second copy of either is a defect.

Decisions already taken (do not reopen):
- Warehouse = name, optional head (kepala gudang, free text, 0 to 80 characters), active flag, and a default flag. Every company has exactly one default warehouse; it cannot be deactivated or lose the flag except by marking another one as the default (one atomic update). The migration seeds one default warehouse named "Gudang Utama" for every company row that exists; no company-creation operation exists yet, so record in docs/modules/masterdata.md that creating a company later must create its default warehouse in the same transaction.
- Rack = a name and an active flag, nothing else; it has no relation to a warehouse (decided by the developer on 2026-12-03). Name unique per company, case-insensitive. A product has zero or one rack. Pickers show the rack name as it is (a user who wants the warehouse in it types it into the name, as the reference does).
- For both: names are trimmed, 1 to 60 characters; deactivate instead of delete; an inactive entry cannot be newly assigned (a product cannot get an inactive rack), but products that already have it keep it and still show it.
- Racks are informational in this slice: where the product is shelved. Do not add any warehouse or rack column to inventory tables or any stock operation.
- The create forms keep the hint "make sure it is not registered yet".

Step 1 - docs only: update docs/modules/masterdata.md (data model, operations, permissions, error codes, screens; replace the free-text `rack` decision by these, dated), docs/glossary.md ("Gudang", "Rak"), docs/design-system.md if a UI rule changes. In docs/modules/inventory.md (section "Deferred") write the open question: "Stock location: should every stock movement carry a warehouse_id (resolved to the company's default warehouse today)? Decision needed from the developer BEFORE the first inventory migration (Phase 2), because the ledger is append-only and a column added later cannot be filled for old rows." Do not decide it. Report the open points you want me to confirm (at least: whether the rack picker needs ms.rack.read or the product permissions are enough; whether ListProducts gets a rackId filter, suggest yes; permission names masterdata.warehouse.* and masterdata.rack.*).
Step 2 - migration (naming per docs/conventions/naming.md section 2): tables ms_warehouses (company_id, name, head_name, is_active, is_default, audit columns; unique index on company_id + lower(name); partial unique index allowing one default per company) and ms_racks (company_id, name, is_active, audit columns; unique index on company_id + lower(name); no warehouse column); ms_products gets rack_id (nullable foreign key, ON DELETE RESTRICT, index). Seed the default warehouse per existing company. In the same migration copy every distinct trimmed value (case-insensitive, first spelling kept) of ms_products.rack into racks of the company, set rack_id, and drop the text column rack. Grant ms.warehouse.read|write and ms.rack.read|write to the Administrator group. Show me the SQL before running it; never run docker compose down -v.
Step 3 - OpenAPI (spec first, then make gen): for each master the operations List (search, isActive filter, cursor), Create, Get, Update (rename, head, active flag; warehouse default flag; a rack is renamed or switched active only); in the product schemas remove the string `rack`, add rackId (write) and rack as id and name (read); if confirmed, add the rackId filter to ListProducts. Error codes: WAREHOUSE_NAME_TAKEN (409), WAREHOUSE_NOT_FOUND (404), DEFAULT_WAREHOUSE_REQUIRED (422), RACK_NAME_TAKEN (409), RACK_NOT_FOUND (404), RACK_INACTIVE (422). Audit entity strings warehouse and rack; the product history shows rack changes.
Step 4 - backend (domain, app, httpapi, store): rules above, each in the domain layer, with tests: name uniqueness per company case-insensitive for both masters, exactly one default per company (concurrent switch stays consistent), the default cannot be deactivated, a rack of another company is NOT_FOUND, a product keeps an inactive rack, clearing the rack, the data copy of Step 2 on a database that already has free-text racks, permission guards. GetProduct in module.go also returns the rack (id, name); add GetWarehouse and GetRack to module.go for later modules.
Step 5 - web, the two master screens: list routes only, /masterdata/warehouses and /masterdata/racks (check docs/conventions/naming.md), menu labels "Gudang" and "Rak" in the Master data group; create and edit are the dialog of Prompt 1.7 (docs/design-system.md, section 3, "Small masters"). Warehouses: list (search, active filter, default badge, CSV export of loaded rows, print) and a dialog (name, head, active switch in edit mode, a "jadikan gudang utama" action, the latest 5 history entries). Racks: list (name, status; no warehouse column), dialog (name, active switch in edit mode, the latest 5 history entries). Indonesian messages for every new error code, view mode (not disabled fields) without write permission, empty states. Tests per apps/web/AGENTS.md.
Step 6 - web, product form and list: the free-text rack becomes a single select of racks (the name as it is) with the quick-add "+" (the same dialog); only active racks plus the product's current one; the list column "Rak" shows the same label; add the rackId filter if confirmed; read-only detail and CSV export updated.
Step 7 - close: update source/learn.md (what the person now sees; curl examples marked "not yet run" until verified), mark 1.8 in the Progress table of source/start-setup.md with the real PR number, run make check-design and make check. I verify the screens in the browser myself.
Rules: follow AGENTS.md and apps/web/AGENTS.md; no colour literals; do not touch inventory code or any other product field. Screens follow docs/design-system.md, section 10 (the checklist for a new screen): shared blocks only, the list pattern with the pager, the form pattern with FormToolbar, a record without the write permission shown as values (view mode or a data card; NOT disabled inputs), every mutation wrapped in unwrap, every audited field labelled in shared/history/historyFormat.ts, and pnpm exec tsc -b run before you say it is done.
```

**Prompt 1.9: versioning and release gate** (run after 1.8 is merged; the last prompt of Phase 1)

*Decided by the developer on 2026-12-02: one version for the whole system, set by a git tag; tagging starts after Phase 1 is finished and the first tag is `v0.1.0`. The rules are in docs/conventions/versioning.md (read it first; it wins over this prompt). This prompt builds the plumbing and the gate. It never creates a tag: the developer tags and pushes after the release pull request is merged.*

```text
Implement the versioning rules of docs/conventions/versioning.md. Teaching mode: one step at a time, wait for my OK after each, and list every document you updated after each step. Never run git tag to create a tag, never push, and never edit a package.json version (they stay 0.0.0).

Step 1 - plan, no code: read docs/conventions/versioning.md, deploy/AGENTS.md, deploy/Dockerfile.backend, deploy/Dockerfile.web, the compose files, and the Makefile. Report the files you will touch, how the version string reaches each build (the .git folder is not in the Docker build context, so the host computes it and passes it as a build argument), and any open point you want me to confirm. Already decided, do not reopen: GET /api/v1/health returns only the tag string as `version`, and "Tentang" is an entry in the account menu of the top bar (next to "Ubah kata sandi" and "Keluar"; the sidebar has no user area).
Step 2 - build plumbing: Makefile targets `version` (prints `git describe --tags --match 'v*' --dirty --always`, or `dev` when no tag is reachable or git is absent) and `version-exact` (fails unless the tree is clean and HEAD is exactly a v* tag; a pre-release tag such as v1.0.0-rc.1 passes, because staging may run it). The production deploy command in deploy/ must additionally reject a tag that contains "-rc"; implement that check and show me where it sits. Backend: package internal/platform/version with `Version` defaulting to "dev", set with -ldflags -X in deploy/Dockerfile.backend from a build ARG APP_VERSION, and logged once at server start. Web: APP_VERSION build ARG in deploy/Dockerfile.web, exposed to Vite as a define with the fallback "dev". Image label org.opencontainers.image.version in both Dockerfiles. The compose files and the make targets that build images pass APP_VERSION from `make version`. Tests: a Go unit test that the default is "dev" and a Vitest test for the web accessor. Never run docker compose down -v.
Step 3 - API (spec first, then make gen): GET /api/v1/health also returns `version` (string, the tag string only; no commit hash, no machine details). Update the operation, the handler, its test, and the documents the docs rules require for platform operations (platform has no module document; update the place docs/conventions/naming.md and source/learn.md describe health).
Step 4 - web: a "Tentang" entry in the account menu of the top bar opens a small dialog that shows the web version and the backend version (from health). If they differ, say so in Indonesian ("Versi aplikasi dan server berbeda; muat ulang halaman") and never block the user. Follow docs/design-system.md; add the entry to its shell section; no colour literals; tests per apps/web/AGENTS.md.
Step 5 - changelog: create CHANGELOG.md at the repository root in the layout of the versioning document, section 4. Backfill it from git history (git log --merges and the merged PR numbers; do not invent anything): put every merged change of Phase 0 and Phase 1 under `## [Unreleased]` with the headings Added, Changed, Fixed, Breaking changes, Migrations; the Migrations heading lists every migration file up to the latest. The release pull request later turns this section into `## [0.1.0] - <date>`. Show me the file before the next step.
Step 6 - release gate: scripts/check-release.sh and `make release-check VERSION=X.Y.Z` implementing exactly the checks of section 5 of the versioning document (clean tree; on main and equal to origin/main after a fetch; CHANGELOG.md has the `## [X.Y.Z] - date` section; api/openapi.yaml info.version equals X.Y.Z; the tag vX.Y.Z does not exist yet; make check passes). It only reads and reports: it never creates a tag or pushes. Prove it with a mutation test for each failing condition (in a throw-away copy or by restoring files with a checksum, never with git stash). Also extend scripts/check-docs.sh: in diff mode, when the Progress table of source/start-setup.md marks a prompt "done (PR #n)" in the diff, CHANGELOG.md must change in the same diff (error text points to "Closing a phase" in docs/README.md); mutation-test it too. Update docs/README.md only where its text needs the new check described.
Step 7 - agent guardrails: in opencode.json deny creating tags for agents while still allowing `git tag -l`, `git tag --list`, and `git describe`; check how rule order or specificity works in this file and prove the deny with a harmless attempt. Add to the skill review-change: a changelog line exists for the change and no tag or package.json version was touched.
Step 8 - runbook and learn guide: write docs/runbooks/release.md (preconditions; the release pull request; `make release-check`; the developer's tag and push commands; deploy to staging, then to production with version-exact; a deployment log table with the columns environment, version, date, and migration state; the rollback rules of section 7; the backup precondition, pointing to the backup runbook as planned) and update docs/runbooks/README.md and the docs map. Update source/learn.md (the new make targets, where to see the version in the browser and from health, how a release is made), marking every command you could not run "not yet run". Update deploy/AGENTS.md.
Step 9 - dry run and hand-over: run make version, make version-exact (expected to fail now: no tag, untracked work), and make release-check VERSION=0.1.0 (expected to fail for the right reasons); show the output. Then mark 1.9 in the Progress table of source/start-setup.md with the real PR number once I give it, add a line under [Unreleased] for this prompt, and run make check-design and make check. Finish with the exact checklist I follow to release v0.1.0 after this prompt is merged and the Phase 1 exit criteria pass: release PR `chore(release): v0.1.0`, make release-check VERSION=0.1.0, then I run `git tag -a v0.1.0 -m "..."` and `git push origin v0.1.0` myself.
Rules: follow AGENTS.md; no secrets; do not create or move a tag; the version of a build always comes from git, never from a hand-edited file.
```

**Exit criteria:** create the first Administrator with `createadmin`, log in from the browser, create a group and a user, change a password, create products with tiered units; the audit log records the actions; the Playwright test from 1.3c passes against the dev stack; the app shell uses the interface tokens and Inter (1.6); a product can have several categories, units chosen from the unit master (1.7), and one rack from the rack master (1.8); `make release-check VERSION=0.1.0` passes and the developer tags `v0.1.0` (1.9, `docs/conventions/versioning.md`); `make check` green. Update `source/learn.md` if any documented step changed.

---

## Phase 2: Walking skeleton (first vertical slice, thin across modules)

**Goal:** login -> create product -> receive goods with batch and expiry -> sell at POS with FEFO -> automatic balanced journal. Everything is minimal on purpose; it proves every layer works together. Documents already follow ADR-0010 (draft / confirmed / posted / cancelled, immutable once confirmed or posted, server-assigned numbers, list and form views). **Stock location is decided (2026-12-30): every stock movement carries a `warehouse_id` (`docs/modules/inventory.md`, ADR-0004), filled with the company's default warehouse.**

**Prompt 2.1: finance minimal**

```text
Implement the minimum of module finance per docs/modules/finance.md and skill post-journal: tables account_*, a seeded minimal chart of accounts (cash, inventory, accounts payable, VAT output, sales revenue, cost of goods sold), journal entries and lines (append-only via trigger), PostJournal (rejects unbalanced with JOURNAL_UNBALANCED; propose whether to also add a deferred constraint trigger that rejects an unbalanced journal even when another module writes the tables directly, ADR-0004, and wait for my decision) and ReverseJournal exposed in module.go. Integration tests: balance check, append-only, reversal. No reports yet.
```

**Prompt 2.2: inventory minimal**

```text
Implement the minimum of module inventory per docs/modules/inventory.md, ADR-0005, and skill stock-movement: tables stock_*, batches (batch number, expiry date; implicit batch when tracks_batch is false), append-only stock_movements (trigger), Receive and ReserveAndIssue (FEFO, split across batches, skip expired, INSUFFICIENT_STOCK; the convention is that other modules call these instead of writing the tables directly, ADR-0004), cost per batch, each movement posts its journal through finance in the same transaction. Table-driven unit tests for FEFO allocation and an integration test proving concurrent issues cannot oversell a batch.
```

**Prompt 2.3: purchase goods receipt (minimal)**

```text
Implement only the goods receipt of module purchase: an endpoint and a page to receive goods against a supplier with mandatory batch number and expiry date for batch-tracked products (BATCH_REQUIRED / EXPIRY_REQUIRED). It calls inventory.Receive and creates the payable journal in one transaction. SP, supplier invoices, returns, and payments are later phases.
```

**Prompt 2.4: POS sale (minimal)**

```text
Implement the minimum of module pos per docs/modules/pos.md: a sale with lines, FEFO issue through inventory, single cash payment, journal (cash, revenue, VAT if taxable, COGS and inventory using batch cost), client_request_id idempotency (a replay returns the original result), server-assigned invoice number, and a minimal POS screen in PosLayout. Add the sale balance identity as a property test. No sessions, split payments, void, or receipts yet.
```

**Prompt 2.5: end-to-end test**

```text
Write one Playwright test for the walking skeleton: log in, create a product, receive goods with two batches of different expiry, sell more than one batch's quantity, then assert stock per batch (earliest expiry consumed first) and that the journal balances. Run it against the dev stack (make dev-up) with the Administrator and environment variables pattern from Prompt 1.3c (E2E_USERNAME, E2E_PASSWORD), with unique names because the ledger and audit log are append-only. Fix anything the test exposes.
```

**Prompt 2.6: document history**

```text
Add the simple version of document history (ADR-0010): every document page shows who did what and when and what changed (status changes, edits to a draft, posting, cancelling), read from the audit trail of module identity. Write it once as a reusable component and endpoint pattern, then use it on the goods receipt and the sale. No messages or attachments.
```

**Prompt 2.7: cancel a goods receipt**

*Added by the developer on 2027-01-01. A posted receipt cannot be taken back yet, so a mistake stays in stock and in the ledger. Run it before real data is entered.*

```text
Add cancelling to the goods receipt of module purchase (ADR-0010): a posted receipt becomes cancelled, with a required reason, who, and when. Nothing is updated or deleted in the stock book or the ledger: inventory writes reversing stock movements and finance.ReverseJournal writes the reversing journal, all in one transaction, dated the day of the cancellation (Asia/Jakarta). Refuse it when any stock of the receipt's batches has already been issued or used (the supplier return of Prompt 5.3 covers that case), and when it is already cancelled. A new permission, purchase.receipt.cancel, granted to Administrator. The detail and list pages show the status, the reason, and a confirmation before cancelling. Propose the design first (the status column and the append-only trigger of the receipt, how inventory reverses a receipt, error codes, a worked example for credit and for cash) and wait for my decision. Tests for stock and ledger after a cancellation. Update docs/modules/purchase.md, inventory.md, finance.md, and docs/glossary.md.
```

**Exit criteria:** the end-to-end test passes; a goods receipt can be cancelled and leaves stock and ledger balanced; document history works on the goods receipt and the sale; `docs/modules/*.md` for the touched modules match the code (run the Docs sync prompt); `make check` green. Run the Review prompt on the whole phase.

---

## Phase 3: Inventory (full)

**Prompt 3.1: stock card and Product List**

```text
Add the stock card per product and per batch (movement history with running balance) and the Product List: build the ProductListPage as a read query that joins the stock_* stock tables with ms_products (cross-module reads are allowed, ADR-0001). Both support filters, CSV export, and browser print. Before building, decide how a full-result CSV export works (the shared export from 1.3b covers only loaded rows): propose a spec-first pattern, for example a GET operation with the same filters that streams text/csv, and wait for my OK; reuse it for every later report. Update docs/modules/inventory.md.
```

**Prompt 3.2: expiry report and stock figures**

```text
Add the Expiry report (expired and near-expiry, configurable threshold) with the warning shown on the stock screen and POS, with CSV export and print. Make sure the stock figures are available as one reusable query (or optional view v_inventory_product_stock), per product: the stock on hand (only batches that are not expired, in the smallest unit) and the nearest expiry, because the Defecta in module purchase will read it. The Defecta itself is built in Phase 5, not here. Update docs/modules/inventory.md.
```

**Prompt 3.3: stock take and opening balance**

```text
Add stock take (physical count produces adjustment movements and a journal through finance, permission stock.stocktake.write) and the opening-balance goods receipt (its own journal, no shortcut around the ledger). Corrections are reversing movements only. Tests include a stock take that changes batch quantities and keeps the book append-only.
```

**Prompt 3.4: FEFO setting and override**

```text
Make FEFO automatic by default as a setting, and add the permission pos.sale.override_batch with a recorded reason for manual batch choice. Hide batch choice for cashiers without the permission. Cover with unit and integration tests and update docs/modules/inventory.md and docs/modules/pos.md.
```

---

## Phase 4: Finance (full)

**Prompt 4.1: chart of accounts and journals UI**

```text
Complete the chart of accounts (standard Indonesian seed, editable), journal list and detail, and manual journals with the same balance rules. Manual journals are still append-only; corrections use reversal. Document the rounding rules (per-line and sale rounding_amount) in docs/modules/finance.md.
```

**Prompt 4.2: ledger reports**

```text
Build General Ledger, Trial Balance, Income Statement, Balance Sheet, and Financial Statements. They read only the ledger (no summary tables), with period filters, CSV export, and browser print. Add integration tests that cross-check report totals against posted journals.
```

**Prompt 4.3: accounts payable and cash**

```text
Build accounts payable per supplier (PBF) with ageing, supplier payments, and cash/bank accounts. Payments post journals in the same transaction. Report: Accounts Payable per PBF with CSV and print. Customer receivables stay deferred.
```

---

## Phase 5: Purchase (full)

**Prompt 5.1: purchase orders (SP)**

```text
Build the purchase order (SP) per docs/modules/purchase.md: order_type regular, general, precursor, oot, psychotropic, narcotic, medical_device; a separate number sequence per type per company; printable (browser print, Indonesian text, company and APJ details); a status field that leaves room for a future approval step. Do NOT build approval now. Link goods receipt to an SP. Use the ADR-0010 statuses for the SP (draft, confirmed, cancelled); how much of a confirmed SP is received comes from the goods receipts, not from extra statuses, so quantity on order can be computed later.
```

**Prompt 5.2: Defecta, cart, and purchase plan**

```text
Build the Defecta in module purchase exactly as described in docs/modules/purchase.md (section "Defecta, cart, and purchase plan"). Show per product: min_stock, max_stock, stock (joined from the stock_* tables), last supplier, quantity on order, quantity in the cart, and a Buy button. Buy opens a choice of supplier and quantity and adds the row to the cart; saving the cart creates draft purchase plans automatically (one per supplier). Add the conversion of a plan into SP(s), split by supplier and order_type. Read stock and min/max with joins on the stock_* and ms_products tables (cross-module reads are allowed, ADR-0001). The assumptions listed in that section are not approved yet: propose the design for each (which rows show, suggested quantity, last supplier, on order, cart scope, plan to SP split) and wait for my decision before building. CSV export and print for the list. Update docs/modules/purchase.md and docs/glossary.md.
```

**Prompt 5.3: supplier invoices, returns, payments**

```text
Add supplier invoices (faktur PBF) matched to goods receipts, returns to the supplier (reversing stock movements and journals), and the payment flow into finance. Add the Purchase report (period, supplier, product, order type) with CSV export and print.
```

---

## Phase 6: POS (full)

**Prompt 6.1: cashier sessions**

```text
Add cashier sessions: open and close a shift with cash reconciliation and the difference posted through finance. A sale requires an open session (SESSION_NOT_OPEN).
```

**Prompt 6.2: payments and document charges**

```text
Add split payments across configurable channels (cash, transfer, QRIS, debit), document-level discount, embalase_fee, service_fee, shipping, additional cost, and rounding_amount, with tax per product. Keep the sale balance identity property test green and extended. Credit and receivables are deferred.
```

**Prompt 6.3: void**

```text
Add void: a reversing document with reversing stock movements and a reversing journal, never a delete. Permission pos.sale.void, audit entry, tests for stock and ledger after a void.
```

**Prompt 6.4: receipt and POS ergonomics**

```text
Add receipt printing from the browser (58/80 mm print CSS, Indonesian text), barcode scanner input (keyboard type), and a touch-friendly PosLayout rendered inside the app shell (the sidebar stays and can collapse; see docs/design-system.md). Add the Sales report (by period, session, product, payment channel) and gross profit per sale (sale minus batch cost) with CSV export and print.
```

**Prompt 6.5: prescription hook**

```text
Add the neutral prescription_ref field on sales and the rule that controlled drug classes require a verified prescription_ref (PRESCRIPTION_REQUIRED). pos must know nothing else about prescriptions. Mark which classes and rules need APJ confirmation in docs/modules/pos.md and ask me before hard-coding any class list.
```

---

## Phase 7: Pharmacy

**Prompt 7.1: patients and doctors**

```text
Build module pharmacy per docs/modules/pharmacy.md: patients and doctors owned only here (other modules store IDs), permission pharmacy.patient.read with audit on every read, and no personal data in logs, tests, or examples (use invented data).
```

**Prompt 7.2: prescription workflow and dispensing**

```text
Build the prescription workflow received -> verified (APJ) -> prepared -> dispensed. Dispensing creates a sale through the pos interface with prescription_ref and issues stock FEFO inside one transaction. Add simple compounding (ingredients, quantities, compounding fee). Mark every regulatory assumption with "Needs APJ confirmation" and ask me before choosing retention periods or APJ-only rules.
```

**Prompt 7.3: labels and controlled-substance log**

```text
Add drug label (etiket) printing from the browser (label print CSS, Indonesian text) and the controlled-substance log for narcotics and psychotropics recorded on every relevant movement. Export of that log stays deferred, but keep the data it will need.
```

---

## Phase 8: Hardening and go-live

**Prompt 8.1: initial data import**

```text
Add CSV import with templates for products (units, drug class, min/max stock), suppliers, opening stock per batch with expiry and batch cost, and opening account balances. Stock and balances must go through the opening-balance receipt/journal path (no shortcut around the ledger). Validate rows, report errors per row, and make the import idempotent.
```

**Prompt 8.2: backups and restore**

```text
Create the backup runbook and scripts in deploy/ and docs/runbooks/: daily encrypted pg_dump to storage outside the server, retention 30 daily plus 12 monthly, and a restore procedure that I can test monthly. Never use docker compose down -v. Ask me for the storage target; do not invent credentials. The reserved variables BACKUP_TARGET and BACKUP_ENCRYPTION_KEY are in deploy/.env.prod.example (commented); wire them in the compose production override and run the job per environment with make dc ENV=prod.
```

**Prompt 8.3: security and audit review**

```text
Review the whole repository against AGENTS.md and docs for: permission checks on every endpoint, personal data in logs, secrets in git, session cookie flags, argon2id parameters, audit trail coverage (patient data, stock corrections, Administrator actions), and SQL injection or unsafe string building. Include the open items in docs/modules/identity.md ("Known limitations"): login rate limit or lockout, the always-on Secure cookie, read endpoints not yet filtered by company_id, and the two clocks for session expiry. Report findings with path:line and severity; do not fix until I decide.
```

**Prompt 8.4: staging and release**

```text
Staging already runs on a developer machine (make stg-up, deploy/.env.stg.example). Decide with me whether staging also runs on a server, and if so reuse the same compose project pattern with its own database and secrets. Add a release runbook (migrate, deploy, verify, rollback), and a smoke test script run after each deploy. Confirm with me the VPS details and domain; do not invent them.
```

**Prompt 8.5: APJ confirmation checklist**

```text
List every item in docs/ tagged "Needs APJ confirmation" (controlled-drug rules, prescription retention, APJ-only actions, SP types per approver, taxable products, Defecta formula). Produce one checklist document I can take to my APJ and accountant, with the exact current assumption for each item and the module doc it lives in.
```

**Exit criteria:** import tested on a copy of real data, backup and restore proven, security review findings resolved, APJ checklist answered and the docs updated, `make check` green, staging verified.

---

## After go-live

Pick one deferred item from `docs/architecture.md` section 9 (customer receivables, membership/points, tiered pricing, SP approval, offline POS, multi-pharmacy, SATUSEHAT/BPJS, controlled-drug report export), write an ADR for it, and run it as a new phase with the same pattern: preamble, plan, one slice per prompt, review, docs sync.
