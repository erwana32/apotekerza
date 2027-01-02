# Learn apotekerza, step by step

A hands-on tour of this repository: install the tools, run the quality gate, start the stack, look inside the database, and call the API. Every step says what to type, what you should see, and why it matters. Do the steps in order; each one builds on the previous one.

This guide is for **learning and operating** the project. The prompts that **build** the application (phase by phase, for the AI) are in `source/start-setup.md`. Rules for AI and for humans are in `AGENTS.md` and `docs/`.

Every command and every expected output below was run on macOS (Apple silicon) against the state of `main` at that time: sections 1 to 10 on 2026-11-27, the database listings in section 9 refreshed on 2026-12-03 against the running dev database (Prompt 1.7). The masterdata API examples in section 10 are written from `api/openapi.yaml` and are marked as such until they are run; the notes on the screens say whether anyone has walked through them in a browser. Lines starting with `$` are what you type. Lines without `$` are what you should see (shortened where it says `...`).

## Contents

1. [Install the tools](#1-install-the-tools)
2. [Get the code and look around](#2-get-the-code-and-look-around)
3. [Install dependencies](#3-install-dependencies)
4. [Run the quality gate](#4-run-the-quality-gate)
5. [Code generation (spec first)](#5-code-generation-spec-first)
6. [Run the tests](#6-run-the-tests)
7. [Start the dev stack](#7-start-the-dev-stack)
8. [Call the health API](#8-call-the-health-api)
9. [Look inside the database](#9-look-inside-the-database)
10. [Create the first Administrator and log in](#10-create-the-first-administrator-and-log-in)
11. [Staging and production environments](#11-staging-and-production-environments)
12. [Your daily workflow](#12-your-daily-workflow)
13. [Troubleshooting](#13-troubleshooting)
14. [Command cheat sheet](#14-command-cheat-sheet)

---

## 1. Install the tools

You need five things on your machine.

| Tool | Version | Why |
|---|---|---|
| Go | 1.26 or newer | The backend. `apps/backend/go.mod` says `go 1.26.0` |
| Node.js | a current LTS or newer (the web image uses Node 25) | The web app and the generated TypeScript client |
| pnpm | 10.34.9 (pinned in `package.json`) | Package manager for `apps/web` and `packages/api-client` |
| Docker Desktop | current | PostgreSQL, the dev stack, and the integration tests |
| GNU Make | any | Every project command is a `make` target |

Optional: **OpenCode**, the AI tool the repository is configured for (`opencode.json`, `.opencode/`).

Check what you have:

```sh
$ go version
go version go1.27.4 darwin/arm64
$ node -v
v25.9.0
$ corepack enable
$ pnpm -v
10.34.9
$ docker version --format '{{.Server.Version}}'
$ make --version | head -1
```

`corepack enable` makes the `pnpm` that is pinned in `package.json` available, so everyone uses the same pnpm version. If `pnpm -v` prints a different number, run `corepack prepare pnpm@10.34.9 --activate`.

Docker must be **running** (the whale icon is up) before you reach step 6.

## 2. Get the code and look around

```sh
$ git clone https://github.com/erwana32/apotekerza.git
$ cd apotekerza
$ ls
```

The map of the repository (full table in `README.md`):

```text
apotekerza/
├── AGENTS.md              rules for AI (and a good first read for you)
├── api/openapi.yaml       the API contract: the source of truth
├── apps/
│   ├── backend/           Go: cmd/ (server, migrate, createadmin), internal/<module>/, migrations/
│   └── web/               React + TypeScript (Vite, Tailwind)
├── packages/api-client/   generated TypeScript client (never edited by hand)
├── deploy/                Docker Compose, Caddyfiles, Dockerfiles, .env templates
├── docs/                  architecture, ADRs, module docs, conventions, glossary
├── scripts/               checker scripts (naming rules)
└── source/                logo files, start-setup.md (build prompts), learn.md (this guide)
```

Read these four files first, in this order. They take about twenty minutes and answer most "why is it like this?" questions:

1. `AGENTS.md`: the hard rules (module boundaries, money as decimals, one schema, documents lifecycle).
2. `docs/architecture.md`: the modules and how they depend on each other.
3. `docs/adr/0001-modular-monolith.md`: why one database, one schema, and tables prefixed by module.
4. `docs/conventions/naming.md`: how files, tables, routes, and permissions are named.

The backend module layout you will see everywhere:

```text
apps/backend/internal/<module>/
├── module.go     the only file other modules may import (public interface)
├── domain/       model_*.go: entities and pure rules (no database, no HTTP)
├── app/          service_*.go: one use case per file, owns the transaction
├── httpapi/      handler_*.go, mapper_*.go: thin HTTP layer
└── store/        repo_*.go + queries/query_*.sql: database access (sqlc)
```

The file prefix tells you the role of a file before you open it. `make check-naming` enforces this.

## 3. Install dependencies

```sh
$ pnpm install
$ cd apps/backend && go mod download && cd ../..
```

The Go tools (`sqlc`, `oapi-codegen`, `goose`, `golangci-lint`) are declared in `apps/backend/go.mod` and run as `go tool <name>`, so there is nothing else to install globally. The first run of each tool compiles it, which takes a minute.

## 4. Run the quality gate

```sh
$ make help
```

lists every command. The one to know first:

```sh
$ make check
```

This is the gate every change must pass before merging. It runs five checks in order:

| Part | What it checks |
|---|---|
| `check-naming` | File names follow the prefix rules (`model_`, `service_`, `handler_`, ...) |
| `check-docs` | The documents match the code: module status, every table, permission, operation, and error code is in its module document, no dead links or leftover placeholders |
| `check-design` | UI rules of `docs/design-system.md`: no colour literal in `apps/web/src` outside `index.css`, no arbitrary Tailwind colour, accent-only colours never used as text |
| `gen-check` | Generated code is in sync with `api/openapi.yaml` and the SQL queries |
| `lint` | `go vet`, `golangci-lint` (including the module-boundary rules), and ESLint for the web |
| `test` | Go unit tests and the web unit tests (Vitest) |

Expected: it ends without `Error` and the exit code is `0` (`echo $?`).

You can run any part alone: `make check-naming`, `make check-docs`, `make check-design`, `make lint`, `make test`. Before opening a PR also run `make check-docs-diff`: it fails when the code of a module, a migration, `api/openapi.yaml`, the `Makefile`, or `deploy/` changed without its document.

> `gen-check` compares generated files with what is committed in git. On a clean checkout it passes. If you have uncommitted changes to generated files it reports "out of sync" until you commit them. That is expected, not a bug.

Try it: break a rule on purpose and watch the gate catch it.

```sh
$ touch apps/backend/internal/identity/domain/user.go
$ make check-naming
NAMING: apps/backend/internal/identity/domain/user.go: files in domain/ must start with model_
Naming check failed. See docs/conventions/naming.md
```

Delete the file again: `rm apps/backend/internal/identity/domain/user.go`.

## 5. Code generation (spec first)

This project is **spec first** (ADR-0002): the API is defined in `api/openapi.yaml` and the code is generated from it.

```sh
$ make gen
```

runs three generators:

| Generator | Input | Output |
|---|---|---|
| `oapi-codegen` | `api/openapi.yaml` | Go server interface in `apps/backend/internal/platform/http/gen/` |
| `sqlc` | `apps/backend/internal/<module>/store/queries/*.sql` | typed Go code in `store/gen/` |
| `openapi-typescript` | `api/openapi.yaml` | `packages/api-client/src/generated/api.d.ts` |

Never edit anything in a `gen/` folder or in `generated/`. Change the spec or the SQL, then run `make gen`.

Look at one operation in `api/openapi.yaml`:

```yaml
/api/v1/health:
  get:
    operationId: GetHealth
    x-permission: platform.health.read
    x-public: true
```

- `operationId` becomes the Go method name (`GetHealth`).
- `x-permission` is the permission a user needs. A guard reads it from the spec for **every** operation, so an endpoint cannot be added without a permission.
- `x-public: true` marks the few endpoints that need no login (health and login).

## 6. Run the tests

Three levels, from fast to slow:

```sh
$ make test               # unit tests: Go + web, no Docker needed
$ make test-integration   # Go tests against a real PostgreSQL (needs Docker running)
$ pnpm --filter ./apps/web exec playwright install chromium   # one time
$ make test-e2e           # browser smoke tests
```

The identity screen test signs in with a real Administrator and needs the credentials in the environment (names only; never commit or write the values to a file):

```sh
$ E2E_USERNAME=admin E2E_PASSWORD='your-password' make test-e2e
```

Without those variables, or with no dev stack behind the proxy, that test **skips** with a message instead of failing. The smoke test always runs.

How the integration tests work: `internal/platform/testutil` starts **one** PostgreSQL container for each test package, migrates a template database once, and gives every test its own copy of it. Tests never share data. They run with `-p 1` (one package at a time) so containers do not race. The first run downloads `postgres:17-alpine`.

Expected: a list of `ok  github.com/erwana32/apotekerza/...` lines and no `FAIL`.

Test files sit next to the file they test: `service_authenticate.go` and `service_authenticate_test.go`; integration tests end in `_integration_test.go` and start with `//go:build integration`.

The finance ledger has no screen or API yet, so its tests are the way to see it work (posting, numbering, reversing, and the database rules):

```sh
$ cd apps/backend
$ go test -tags=integration -v ./internal/finance/... ./internal/platform/testutil/
```

The stock book is the same: its tests show receiving, selling the earliest expiry first, and simultaneous sales that cannot oversell (from `apps/backend`):

```sh
$ go test -tags=integration -v ./internal/inventory/...
```

## 7. Start the dev stack

The stack has four services (`deploy/docker-compose.yml`):

```text
postgres  ──healthy──▶  migrate (runs once, exits)  ──succeeded──▶  backend  ──healthy──▶  caddy
```

- `postgres`: PostgreSQL 17, database `db_apotekerza_dev`, user `apotekerza`.
- `migrate`: applies the goose migrations, then exits.
- `backend`: the Go server on port 8080 inside Docker (not published to your machine).
- `caddy`: serves the web build and forwards `/api/*` to the backend. It publishes ports **80** and **443**.

Before you start, make sure ports 80 and 443 are free:

```sh
$ lsof -nP -iTCP:80 -sTCP:LISTEN
```

No output means free. Then:

```sh
$ make dev-up
...
 Container deploy-postgres-1 Healthy
 Container deploy-migrate-1 Started
 Container deploy-backend-1 Healthy
 Container deploy-caddy-1 Started
```

The first build takes a few minutes (Go modules and pnpm install). Later builds use the cache. No `.env` file is needed: the dev defaults are in the compose file.

Check that everything is up:

```sh
$ make dc CMD="ps"
NAME                STATUS
deploy-backend-1    Up ... (healthy)
deploy-caddy-1      Up ...
deploy-postgres-1   Up ... (healthy)
```

`migrate` is not listed because it already finished. Show it with `make dc CMD="ps -a"`, and read what it did:

```sh
$ make dc CMD="logs migrate"
migrate-1  | ... OK   20261126120000_identity_create_tables.sql
migrate-1  | ... OK   20261126121000_identity_seed_administrator.sql
migrate-1  | ... OK   20261127100000_identity_seed_endpoint_permissions.sql
migrate-1  | ... goose: successfully migrated database to version: 20261127100000
```

### `make dc`: one entry point for docker compose

```sh
$ make dc CMD="logs -f backend"             # dev (default); Ctrl+C stops following
$ make dc ENV=stg CMD="ps"                  # staging
$ make dc ENV=prod CMD="ps"                 # production, on the server
```

`ENV` is `dev` (default), `stg`, or `prod`. It picks the right Compose project name, env file, and compose files, so you never type `-p`, `--env-file`, or `-f` yourself.

To stop the stack (your data is kept in a Docker volume):

```sh
$ make dev-down
```

> `make dc CMD="down -v"` also **deletes the database volume**. Use it only when you really want an empty database.

## 8. Call the health API

There are two health endpoints. They are different on purpose.

```sh
$ curl -i http://localhost/api/v1/health
HTTP/1.1 200 OK
Content-Type: application/json
Via: 1.1 Caddy
X-Request-Id: ...

{"status":"ok","version":"v0.1.0"}
```

`version` is the release tag of the running server, or `dev` when no tag is reachable; a build after a tag shows the number of commits since (`v0.1.0-3`). The same value is in the app, at the bottom of the sidebar (`Versi …`). `/api/v1/health` is part of the API contract (`api/openapi.yaml`). It is public, goes through Caddy, and every response carries an `X-Request-Id` that also appears in the backend logs.

```sh
$ make dc CMD='exec backend wget -qO- http://localhost:8080/healthz'
ok
```

`/healthz` is an operational probe outside the contract, used by Docker's own healthcheck. Caddy sends every path that is not `/api/*` to the web app, so `http://localhost/healthz` would return the web page, not `ok`. That is why this one is called from inside the container.

Open `http://localhost/` in a browser to see the web app (currently the Phase 0 skeleton).

## 9. Look inside the database

Open an interactive SQL session in the running Postgres container:

```sh
$ make dc CMD='exec postgres psql -U apotekerza -d db_apotekerza_dev'
db_apotekerza_dev=# \dt
```

(`\q` leaves.) Or run one statement at a time without the prompt:

```sh
$ make dc CMD='exec postgres psql -U apotekerza -d db_apotekerza_dev -c "\dt"'
 Schema |          Name          | Type  |   Owner
--------+------------------------+-------+------------
 public | goose_db_version       | table | apotekerza
 public | id_access_groups       | table | apotekerza
 public | id_audit_log           | table | apotekerza
 public | id_group_permissions   | table | apotekerza
 public | id_sessions            | table | apotekerza
 public | id_user_groups         | table | apotekerza
 public | id_users               | table | apotekerza
 public | ms_companies           | table | apotekerza
 public | ms_contacts            | table | apotekerza
 public | ms_product_categories  | table | apotekerza
 public | ms_product_units       | table | apotekerza
 public | ms_products            | table | apotekerza
 public | ms_products_categories | table | apotekerza
 public | ms_tax_rules           | table | apotekerza
 public | ms_units               | table | apotekerza
 public | ms_racks               | table | apotekerza
 public | ms_warehouses          | table | apotekerza
(17 rows)
```

Things to notice (they come straight from `docs/conventions/naming.md`):

- **One schema, `public`.** The owner of a table is visible from its prefix, a short code of the module: `id_` is identity and `ms_` is masterdata. The other modules will add `account_`, `stock_`, `purchase_`, `pos_`, and `pharmacy_` tables in the same schema (the codes are in `docs/conventions/naming.md`). The tables were first created as `identity_...` and `masterdata_...` and renamed on 2026-12-03; the API paths (`/api/v1/ms/...`) and the permissions (`ms.product.read`) use the same codes, while the Go packages, the web routes, and the document names keep the full module name.
- `ms_units`, `ms_product_categories`, and `ms_products_categories` arrived in Prompt 1.7: the unit master, the category master, and the link between a product and its categories (a pair of ids, no `id` of its own).
- `goose_db_version` is the migration tool's own table, the only one without a module prefix.

**Finance (Prompt 2.1).** Two migrations add four more tables: `account_accounts` (the chart of accounts, six rows for your pharmacy), `account_journal_entries` and `account_journal_lines` (journals), and `account_journal_sequences` (the monthly number counter). The journal tables stay empty until POS and purchasing post to them. `make dev-up` applies the migrations. The commands and lists on this page that show tables and migration versions were captured earlier; the one below has **not yet been run** against the dev stack:

```sh
$ make dc CMD='exec postgres psql -U apotekerza -d db_apotekerza_dev -c "select code, name, system_key from account_accounts order by code"'
```

You should see Kas (`1-1100`), Persediaan Barang Dagang, Hutang Dagang, PPN Keluaran, Penjualan, and Harga Pokok Penjualan (`5-1000`). Journals are append-only: the database refuses to update or delete them, rejects one whose debit and credit differ, and a mistake is corrected by a reversing journal. To erase trial journals before go-live, see `docs/runbooks/reset-trial-data.md`.

**Stock (Prompt 2.2).** One migration adds `stock_batches` (one row per received lot: batch number, expiry date, unit cost) and `stock_movements` (the stock book: what came in and went out, per warehouse). The goods receipt (below) fills them; the POS will take from them. Run on 2026-12-31 against the dev stack:

```sh
$ make dc CMD='exec postgres psql -U apotekerza -d db_apotekerza_dev -c "\dt stock_*"'
 Schema |      Name       | Type  |   Owner
--------+-----------------+-------+------------
 public | stock_batches   | table | apotekerza
 public | stock_movements | table | apotekerza
(2 rows)
```

Both tables are append-only, like the journals, and the database also refuses a batch that would hold less than nothing. Stock is changed only through `inventory.Receive`, `inventory.ReserveAndIssue`, and `inventory.ReverseReceipt` (cancelling a receipt), which post or reverse their journal in the same transaction (`docs/modules/inventory.md`): selling takes the batch that expires first, and two sales cannot take the same stock.

See the built-in group that a migration seeded:

```sh
$ make dc CMD='exec postgres psql -U apotekerza -d db_apotekerza_dev -c "select id, name, is_builtin from id_access_groups"'
                  id                  |     name      | is_builtin
--------------------------------------+---------------+------------
 0193b7a0-0000-7000-8000-000000000001 | Administrator | t
```

and the migrations that were applied:

```sh
$ make dc CMD='exec postgres psql -U apotekerza -d db_apotekerza_dev -c "select version_id, is_applied from goose_db_version order by id"'
   version_id   | is_applied
----------------+------------
              0 | t
 20261126120000 | t
 20261126121000 | t
 20261127100000 | t
 20261201120000 | t
 20261201121000 | t
 20261201122000 | t
 20261201123000 | t
 20261201124000 | t
 20261201125000 | t
 20261203090000 | t
 20261203100000 | t
 20261205100000 | t
(13 rows)
```

The migrations from `20261201...` belong to Phase 1.4: the four `masterdata_create_*` tables, `identity_add_created_by_updated_by` (who created and last changed a user or group), and `identity_grant_masterdata_permissions` (gives the eight masterdata permissions to Administrator; they are `ms.*` now). The two from `20261203...` belong to Prompt 1.7. `20261203090000_platform_rename_table_prefixes` renames the `identity_...` and `masterdata_...` tables to `id_...` and `ms_...`, with their constraints, indexes, the audit-log trigger, and the stored permission names (`identity.user.read` becomes `id.user.read`, `masterdata.product.read` becomes `ms.product.read`). `20261203100000_masterdata_add_product_categories_and_units` creates the two masters and the link table, seeds the 20 starter units for every company, **copies the free-text categories and unit names that products already had into the masters** (two spellings of one name become one entry, with the first spelling kept), links every product, gives every product unit a `unit_id`, drops the old `category` and `unit_name` columns, and grants the four new permissions to Administrator. Both are one-way: their `Down` refuses to run, so take a backup (`docs/runbooks`) before you upgrade an installation that has real data. `make dev-up` applies them through the `migrate` service; you never run goose by hand.`20261205100000_masterdata_add_warehouses_and_racks.sql` (Prompt 1.8) adds `ms_warehouses` (name, kepala gudang, active, default flag) and `ms_racks` (name, active only, no warehouse column), plus `rack_id` on `ms_products` (replacing the old free-text `rack` column). It seeds one default "Gudang Utama" per company and copies existing free-text rack names into the rack master. Like the others, its `Down` refuses to run.

See the one pharmacy that the first masterdata migration seeded (the fixed id is the default company):

```sh
$ make dc CMD='exec postgres psql -U apotekerza -d db_apotekerza_dev -c "select id, name from ms_companies"'
                  id                  |    name
--------------------------------------+-------------
 0193b7a0-0000-7000-8000-000000000002 | Apotek Erza
```

See the units that the Prompt 1.7 migration seeded (not yet run on a freshly created database; a database that already had products also holds every unit name its products used):

```sh
$ make dc CMD='exec postgres psql -U apotekerza -d db_apotekerza_dev -c "select name from ms_units order by name"'
```

On a new installation this lists the 20 starter units: Ampul, Blister, Botol, Box, Buah, Bungkus, Dus, Kaplet, Kapsul, Lembar, Lusin, Pcs, Pot, Renteng, Sachet, Strip, Supp, Tablet, Tube, Vial. Categories are not seeded: `select count(*) from ms_product_categories` is 0 until someone creates one (or the migration copied a free-text category).

Why there is **no user yet**: the first Administrator needs a real password, so it is created by a command, never seeded with a default password. That is the next step.

Try the append-only rule (the audit log refuses changes, enforced by a database trigger). Run this only after step 10 has produced an audit row:

```sh
$ make dc CMD='exec postgres psql -U apotekerza -d db_apotekerza_dev -c "delete from id_audit_log"'
ERROR:  id_audit_log is append-only: DELETE is not allowed
```

## 10. Create the first Administrator and log in

`cmd/createadmin` creates the first user and puts it in the built-in `Administrator` group. The password is read from an environment variable so it never appears in your shell history or the process list.

```sh
$ make dc CMD="exec -e CREATEADMIN_PASSWORD='choose-a-long-password' backend /app/createadmin -username admin"
created administrator "admin" in group "Administrator"
```

- `-company` is optional: it defaults to the first pharmacy (`0193b7a0-0000-7000-8000-000000000002`), the fixed id that the `masterdata` migration seeds. The command fails with a clear message if that row is missing (for example, before migrations have run). Pass `-company <uuid>` only for a branch (cabang) company.
- You no longer need `uuidgen` here. The first pharmacy has one documented id per installation, so a typo cannot split the data across two company rows.
- Usernames are lowercase (`a-z`, `0-9`, `.`, `_`, `-`, 3 to 64 characters) and unique for the whole installation.
- Passwords must be at least 8 characters.

Log in. The server answers with a **session cookie**; `curl -c` saves it in a file and `-b` sends it back:

```sh
$ curl -s -i -c cookies.txt -H 'Content-Type: application/json' \
    -d '{"username":"admin","password":"choose-a-long-password"}' \
    http://localhost/api/v1/id/login
HTTP/1.1 200 OK
Set-Cookie: apotekerza_session=...; Path=/; Expires=...; HttpOnly; Secure; SameSite=Lax

{"permissions":["id.audit.read","id.group.read", ...],"user":{...}}
```

The cookie is `HttpOnly` (JavaScript cannot read it) and `Secure`. curl and Chrome send a `Secure` cookie to `http://localhost`; **Safari does not**, so use Chrome for browser tests on localhost.

Now use the session:

```sh
$ curl -s -b cookies.txt http://localhost/api/v1/id/me
{"permissions":[...],"user":{"displayName":"Administrator","username":"admin",...}}

$ curl -s -b cookies.txt http://localhost/api/v1/id/permissions
{"items":["id.audit.read","id.group.read","id.group.write","id.session.write","id.user.read","id.user.write","platform.health.read"]}
```

The permission list is not typed by hand: it is read from every `x-permission` in `api/openapi.yaml`.

Create an access group and a user in it:

```sh
$ curl -s -b cookies.txt -H 'Content-Type: application/json' \
    -d '{"name":"Kasir","permissions":["id.user.read"]}' \
    http://localhost/api/v1/id/access-groups
{"id":"<group-id>","isBuiltin":false,"name":"Kasir","permissions":["id.user.read"],...}

$ curl -s -b cookies.txt -H 'Content-Type: application/json' \
    -d '{"username":"kasir.satu","displayName":"Kasir Satu","password":"another-password","groupIds":["<group-id>"]}' \
    http://localhost/api/v1/id/users
```

(Use the `id` from the first response in place of `<group-id>`.)

Four behaviours worth seeing with your own eyes:

```sh
# 1. Pagination is keyset-based: ask for one item, get a cursor for the next page.
$ curl -s -b cookies.txt 'http://localhost/api/v1/id/users?limit=1'
{"items":[{"username":"admin",...}],"nextCursor":"..."}

# 2. The last Administrator cannot be deactivated (the id comes from the "me" response).
$ curl -s -X PATCH -b cookies.txt -H 'Content-Type: application/json' \
    -d '{"displayName":"Administrator","isActive":false}' \
    http://localhost/api/v1/id/users/<your-user-id>
{"code":"LAST_ADMINISTRATOR","message":"at least one active Administrator must remain"}

# 3. Permissions are enforced: log in as kasir.satu, then ask for the access groups.
$ curl -s -c kasir.txt -H 'Content-Type: application/json' \
    -d '{"username":"kasir.satu","password":"another-password"}' http://localhost/api/v1/id/login
$ curl -s -b kasir.txt http://localhost/api/v1/id/access-groups
{"code":"PERMISSION_DENIED","message":"permission denied"}

# 4. Logout revokes the session at once.
$ curl -s -o /dev/null -w '%{http_code}\n' -X POST -b cookies.txt -c cookies.txt http://localhost/api/v1/id/logout
204
$ curl -s -b cookies.txt http://localhost/api/v1/id/me
{"code":"SESSION_EXPIRED","message":"session is missing or expired"}
```

Finally, read who did what. Every create, update, login, and logout is recorded:

```sh
$ curl -s -b cookies.txt 'http://localhost/api/v1/id/audit-events?limit=5'
```

> The audit log is append-only, so these test users and their history stay in your dev database. If you want a clean slate, `make dev-down` and then remove the volume (`make dc CMD="down -v"`).

Delete `cookies.txt` and `kasir.txt` when you finish; they hold live session tokens.

### Master data over the API (Phase 1.4)

Sign in as Administrator first (`cookies.txt` from the commands above). **After upgrading to Phase 1.4, and again after Prompt 1.7, sign in again**: permissions are read at login. Phase 1.4 added eight, and Prompt 1.7 added four (`ms.category.read|write`, `ms.unit.read|write`) and renamed the others (`identity.*` became `id.*`, `masterdata.*` became `ms.*`), so an old session does not have the names the API checks now. These examples come from `api/openapi.yaml` and `docs/modules/masterdata.md`; they have not been run in this guide yet, so compare the output with the error table of that document if something differs.

```sh
# 1. A tax rule (no tax rule is seeded; a product without one is not taxable). Rate is a decimal string.
$ curl -s -b cookies.txt -H 'Content-Type: application/json' \
    -d '{"name":"PPN 11%","ratePercent":"11.00","isActive":true}' \
    http://localhost/api/v1/ms/tax-rules

# 2. A product with tiered units. A unit is chosen from the unit master by its id (see the next
#    section for how to list the units). Exactly one unit has conversionFactor 1 (the smallest unit);
#    other factors are whole numbers, and every unit has its own selling price.
$ TABLET=$(curl -s -b cookies.txt 'http://localhost/api/v1/ms/units?search=Tablet' | jq -r '.items[0].id')
$ STRIP=$(curl -s -b cookies.txt 'http://localhost/api/v1/ms/units?search=Strip' | jq -r '.items[0].id')
$ curl -s -b cookies.txt -H 'Content-Type: application/json' -d '{
    "code":"obt-0001","name":"Paracetamol 500 mg","productType":"drug","drugClass":"otc","tracksBatch":true,
    "isSold":true,"referenceCostAmount":"300.00","hetAmount":"600.00",
    "units":[{"unitId":"'$TABLET'","conversionFactor":1,"sellingPriceAmount":"500.00"},
             {"unitId":"'$STRIP'","conversionFactor":10,"sellingPriceAmount":"5000.00"}]}' \
    http://localhost/api/v1/ms/products
```

What to notice:

- The SKU comes back as `OBT-0001`: the server trims and uppercases it. Create it again and you get `PRODUCT_CODE_TAKEN` (409).
- Change the Strip price to `7000.00` and the call fails with `PRICE_EXCEEDS_HET` (422): a unit price may not exceed HET times its conversion factor (10 x 600).
- Send two units with factor 1 and you get `DUPLICATE_SMALLEST_UNIT`; send none and you get `SMALLEST_UNIT_REQUIRED`. Use the same unit in two rows and you get `UNIT_NAME_DUPLICATE`; the answer's `details.unitId` says which unit.
- The two `jq` lines only read an id out of the JSON answer (`jq` is optional: without it, copy the `id` of the unit from the list by hand).
- Every response carries `createdBy` and `updatedBy`; every write also adds a row to the audit log. Deactivating a product means `isSold: false`, never a delete (there is no delete endpoint).
- `GET /api/v1/ms/products?search=parasetamol` and `GET .../contacts` use the same keyset pagination as the identity lists.
- The pharmacy itself is `GET` or `PATCH /api/v1/ms/companies/0193b7a0-0000-7000-8000-000000000002` (SIA, APJ, SIPA, STRA); there is no endpoint to create a company.

### Product categories and units over the API (Prompt 1.7)

**Not yet run.** These calls are written from `api/openapi.yaml` and `docs/modules/masterdata.md` and have been exercised by the integration tests, but not typed into a terminal for this guide. Sign in again first (see above), then:

```sh
# 1. The units are seeded: list them (a page of at most 100, with a cursor for the next one).
$ curl -s -b cookies.txt 'http://localhost/api/v1/ms/units?limit=5'
$ curl -s -b cookies.txt 'http://localhost/api/v1/ms/units?search=tab&isActive=true'

# 2. Create a category (a name and nothing else). Categories are not seeded.
$ curl -s -b cookies.txt -H 'Content-Type: application/json' \
    -d '{"name":"Flu & Batuk"}' http://localhost/api/v1/ms/product-categories

# 3. Give a product up to three categories. The whole set is replaced on every update.
$ curl -s -b cookies.txt -H 'Content-Type: application/json' \
    -d '{"name":"Vitamin"}' http://localhost/api/v1/ms/product-categories
#    then send "categoryIds":["<id of Flu & Batuk>","<id of Vitamin>"] in the product body.

# 4. Rename or deactivate: a full replace of the name and the active flag (there is no delete).
$ curl -s -X PUT -b cookies.txt -H 'Content-Type: application/json' \
    -d '{"name":"Flu dan Batuk","isActive":false}' \
    http://localhost/api/v1/ms/product-categories/<id>

# 5. Filter the product list by category.
$ curl -s -b cookies.txt 'http://localhost/api/v1/ms/products?categoryId=<id>'
```

What to notice:

- A name is trimmed, 1 to 60 characters, and unique per company without regard to case: create `flu & batuk` after `Flu & Batuk` and you get `PRODUCT_CATEGORY_NAME_TAKEN` (409); for a unit it is `UNIT_NAME_TAKEN`.
- Four categories on one product give `PRODUCT_CATEGORY_LIMIT_EXCEEDED` (422), and the product is not saved.
- An unknown id, or one of another company, is `PRODUCT_CATEGORY_NOT_FOUND` or `UNIT_NOT_FOUND` (404). An inactive entry cannot be newly assigned (`PRODUCT_CATEGORY_INACTIVE`, `UNIT_INACTIVE`, 422), but a product that already has it keeps it: deactivate a category and the product still lists it, and you can still save the product.
- Rename a category and every product shows the new name at once; the product's history shows the new name from then on, and older entries keep the old one.
- A product's `categories` come back as `[{id, name}]` ordered by name (an empty list when there are none), and each unit row carries `unitId` and `unitName`.
- The permissions are `ms.category.read|write` and `ms.unit.read|write`. The product form needs both read permissions to fill its selects; a user who holds only `ms.product.read` can still open a product, because the detail shows what the product itself carries.

### Warehouses and racks over the API (Prompt 1.8)

**Not yet run.** These calls are written from `api/openapi.yaml` and `docs/modules/masterdata.md` and have been exercised by the integration tests, but not typed into a terminal for this guide. Sign in again first (see above), then:

```sh
# 1. List warehouses (a page of at most 100, with a cursor).
$ curl -s -b cookies.txt 'http://localhost/api/v1/ms/warehouses?limit=5'

# 2. Create a warehouse (name and optional kepala gudang).
$ curl -s -b cookies.txt -H 'Content-Type: application/json' \
    -d '{"name":"Gudang Utama","headName":"Budi Santoso","isActive":true}' \
    http://localhost/api/v1/ms/warehouses

# 3. List racks.
$ curl -s -b cookies.txt 'http://localhost/api/v1/ms/racks?limit=5'

# 4. Create a rack (a name and nothing else; no warehouse column).
$ curl -s -b cookies.txt -H 'Content-Type: application/json' \
    -d '{"name":"Rak A1","isActive":true}' \
    http://localhost/api/v1/ms/racks

# 5. Assign a rack to a product (rackId is the id from the rack master).
$ curl -s -b cookies.txt -H 'Content-Type: application/json' -d '{
    "code":"obt-0001","name":"Paracetamol 500 mg","productType":"drug",
    "rackId":"<rack id from step 4>"
}' http://localhost/api/v1/ms/products

# 6. Filter products by rack.
$ curl -s -b cookies.txt 'http://localhost/api/v1/ms/products?rackId=<rack id>'
```

What to notice:

- A warehouse name is trimmed, 1 to 60 characters, and unique per company case-insensitively: create a duplicate name and you get `WAREHOUSE_NAME_TAKEN` (409); for a rack it is `RACK_NAME_TAKEN`.
- An unknown rack id, or one of another company, is `RACK_NOT_FOUND` (404); an inactive rack cannot be newly assigned (`RACK_INACTIVE`, 422).
- Clearing the rack is allowed: send `rackId` as absent or `null` in an update.
- The product form needs `ms.rack.read` to fill the rack select; a quick-add "+" to create a new rack additionally needs `ms.rack.write`.
- A product's `rack` comes back as `{id, name}` (absent when it has none), and `GET /api/v1/ms/products?rackId=<id>` filters products that have that rack.
- The permissions are `ms.warehouse.read|write` and `ms.rack.read|write`. The rack filter on the product list is shown only to a user with `ms.rack.read`.
- The default warehouse cannot be deactivated: trying to set `isActive: false` on it returns `DEFAULT_WAREHOUSE_REQUIRED` (422). There is no "Jadikan gudang utama" action and no default badge in the UI — changing the default is an application-code or migration operation.

### The same flow in the browser

The tasks above have screens now. Open `http://localhost/login` and sign in with the Administrator you just created:

- **Pengguna** (`/identity/users`) lists users with search, an active/inactive filter, CSV export, and print. **Pengguna baru** creates an account; the username rule is shown under the field.
- The user's detail page shows the account, its groups, and its **Riwayat** (history). "Ubah" changes the display name, the status switch, and the groups; "Atur ulang kata sandi" sets a new password and ends every session of that user.
- **Grup akses** (`/identity/access-groups`) works the same way. The permission checklist is one box: the note on top, then a section for each module, named by its permission code (for example **id** for identity and **ms** for masterdata), that you can open and close, with **Tutup semua** / **Buka semua** at the top right. A module header says how many of its permissions the group has ("1 dari 4 diberikan") and shows **Hak tinggi** if one of them is Administrator-level, even when the module is closed. Those permissions carry a **Hak tinggi** badge and one short sentence beside their name.
- Your account is at the top right (your initial and name): click it for **Ubah kata sandi** (your own password; it opens a dialog) and **Keluar**. Other devices are signed out; this browser stays signed in.
- Sign in as the `kasir.satu` user you created: the sidebar shows only **Dashboard** and **Pengguna**, and opening `/identity/access-groups` shows "Tidak punya akses". That is the permission check, not a hidden menu.

The history panel needs `id.audit.read`; without it, it is not shown at all.

### Master data screens in the browser (Phase 1.5)

**Not yet run in a browser.** The notes below describe what the screens implement, not something observed on screen; they will be replaced with a walked-through account after a browser check. Do not run Playwright for this phase.

Open `http://localhost/login` in Chrome and sign in as the Administrator. The sidebar group **Master Data** is built from the route tree and filtered by permission:

| Menu entry | Route | What the screen offers |
|---|---|---|
| **Produk** | `/masterdata/products` | Master product list: server search by name, SKU, barcode, manufacturer, or active ingredient; filters Jenis, Golongan obat, Status (Dijual / Tidak dijual), and Kategori (only for a user who may read categories); the everyday columns on screen (the SKU is the small line under the name) and the rest under the table settings icon inside the search box (remembered in your browser; **Kembalikan bawaan** resets it); the header stays while you scroll; a pager at the bottom (10 to 200 rows per page); CSV export of loaded rows (always every column) and print. Each row has **Ubah** and a **⋮** menu with **Riwayat** and **Nonaktifkan**/**Aktifkan**. It is not the Product List of Phase 3. |
| **Kategori produk** | `/masterdata/product-categories` | List of categories with server search and a Status filter, a pager, CSV export, and print. **Kategori produk baru**, **Ubah**, and **Lihat** open one dialog (no page of their own); see "Categories, units, and the product form" below. |
| **Satuan** | `/masterdata/units` | The same screen for the unit master; the 20 starter units are already in the list. |
| **Gudang** | `/masterdata/warehouses` | List of warehouses with server search and a Status filter, a pager, CSV export, and print. **Gudang baru**, **Ubah**, and **Lihat** open one dialog (no page of their own) with **Nama**, **Kepala gudang**, and an **Aktif** switch. Gudang has no default action and no default badge — the default warehouse is seeded per company and is read-only in the API. |
| **Rak** | `/masterdata/racks` | List of racks with server search and a Status filter, a pager, CSV export, and print. **Rak baru**, **Ubah**, and **Lihat** open one dialog with **Nama** and an **Aktif** switch only; a rack has no relation to a warehouse. |
| **Pengaturan > Umum** | `/masterdata/general-settings` | The section **Peringatan Kadaluarsa**: for receiving and for selling, a tick **Cegah … stok hampir/sudah kadaluarsa** and a number of months (0 to 120, 3 at first; both ticks off). Ticked: stock expiring within the months will be refused; not ticked: only a warning. Expired stock is always refused. Nothing uses them until goods receipt and POS exist. **Perusahaan** is now in this menu group too. |
| **Kontak** | `/masterdata/contacts` | List with server search and Pemasok/Pelanggan filters; PBF filters the rows already loaded. The form requires at least one role and allows PBF only for a supplier. |
| **Aturan pajak** | `/masterdata/tax-rules` | List of tax rules with a decimal-string rate (0–100); empty list explains how to create the first rule. |
| **Perusahaan / Apotek** | `/masterdata/companies` | Redirects to the detail of the company id from the session. The detail shows SIA, APJ, SIPA, STRA, address, phone, and email; the edit form changes them. No branch creation. |

On **Produk baru** (`/masterdata/products/new`) and **Ubah**, the identity is always on screen: **Jenis**, **Nama**, **SKU** (with its generator), **Golongan obat**, **Kategori**, and the **Dijual** switch. Three tabs follow: **Satuan & harga** (every unit with its factor and its own selling price on one row, the reference cost, HET, and a **Lihat margin** switch that reveals cost, profit, margin and markup), **Pembelian & stok** (Pajak, **Lacak per batch**, minimum and maximum stock, purchase period), and **Detail** (Pabrik, Barcode, Zat aktif, Bentuk dan kekuatan, NIE, Rak (pilihan dari master rak), **Memerlukan resep**, Indikasi, Catatan lainnya). A complete minimal product needs no tab switch. Fields marked with a red * are required. The title and the tabs stay on screen while you scroll; **Batal**, **Simpan**, and **Belum disimpan** stay in the title row. A failed save opens the first tab with a problem and each tab shows how many fields need fixing. The SKU is generated from the product type and name (`OB-`, `AK-`, `UM-` prefixes) using the rule in `docs/modules/masterdata.md`; a typed SKU is not overwritten. Deferred features (price tiers, online price, commission) are not drawn. On edit, the smallest unit becomes read-only after `SMALLEST_UNIT_LOCKED`. From 1280 px the edit and detail screens keep **Riwayat** in a panel beside the form (about two thirds and one third); below that it sits under the form. A new product uses the full width. The edit panel shows the latest 5 changes with **Lihat semua** for the whole trail; detail shows everything. The panel needs `id.audit.read`.

Sign in as the `kasir.satu` user from the API steps above: a user without any `ms.*.read` permission should see no **Master Data** group, and a direct URL such as `/masterdata/products` should show "Tidak punya akses" (the route guard). Permission-filtered menus and write buttons follow `ms.<resource>.read|write`.

### Categories, units, and the product form (Prompt 1.7)

**Not yet walked through in a browser.** Everything below is what the screens implement, checked by tests and by a build served at `http://localhost`; nobody has yet confirmed it by eye, so treat a difference as a finding and report it. After upgrading, sign in again (permissions are read at login).

1. **Open Master Data > Kategori produk.** The list is empty on a new installation (categories are not seeded); it says "Belum ada kategori produk." and offers **Kategori produk baru**. Press it: a small dialog opens with one field, **Nama**, and the hint "Pastikan kategori ini belum terdaftar." Type a name and press **Simpan**. The dialog closes and "Kategori produk … disimpan." shows once above the list.
2. **Type the same name again, in other letters.** The dialog stays open and the message appears under the name field: "Nama kategori sudah terdaftar. Pakai nama lain."
3. **Press Ubah on a row.** The same dialog shows the name, an **Aktif** switch, and the latest 5 changes under the fields. Turn the switch off and save: the row's badge says **Nonaktif**.
4. **Open Master Data > Satuan.** The 20 starter units are there. It works exactly like the categories.
5. **Open a product, then Ubah.** In **Informasi tambahan**, **Kategori** is a select with chips: pick up to three; a chip has a small x that you can also press with the keyboard; at three the select is disabled. The **+** next to it creates a category without leaving the form and selects it; the product is not saved by that. A deactivated category the product already has stays as a chip marked "nonaktif".
6. **In Umum, each unit is a select of the unit master**, not a text box, with its own **+**. A unit that another row already uses is not offered again. The factor and the price work as before.
7. **Open the product list.** **Filter** has a **Kategori** field (only if you may read categories), and the table settings can turn on a **Kategori** column; **Ekspor CSV** has it always.
8. **Sign in as a user who has only `ms.product.read`.** A product still opens and shows its categories and units as values; **Ubah** and the **+** buttons are not there. A user who has `ms.product.write` but not `ms.category.read` or `ms.unit.read` sees an error with **Coba lagi** on the create and edit screens, because the selects cannot be filled.
9. **The regrouped form (2026-12-04).** Open a product to **Ubah**: Jenis, Nama, SKU, Golongan obat, Kategori and Dijual are on screen before the tabs, and each unit has its price on the same row. Switch **Lihat margin** on to see cost, profit and the two percentages; they change the price and are never saved. In **Pembelian & stok** and **Detail** the remaining fields are together. I looked at this screen against the real API at 1440, 960 and 390 px; the values were yours and nothing was saved.
10. **History beside the form.** On the same edit screen, from 1280 px, **Riwayat terakhir** stays at the right while the form scrolls; **Lihat semua** opens the whole trail in a dialog. Below 1280 px the panel follows the form. On **Produk baru** there is no panel and the form fills the width.
11. **The row menu (yours to walk through).** On the product list, **⋮** opens **Riwayat** (the whole trail in a dialog) and **Nonaktifkan** or **Aktifkan**. Deactivation first asks for confirmation, then re-reads the product and saves it as **Tidak dijual** — the product is never deleted. The menu has no **Hapus**. Without `id.audit.read` Riwayat is absent; without `ms.product.write` the deactivation action is absent; without either there is no **⋮**. Close the dialog with Esc or **Batal**; nothing is saved until you press **Nonaktifkan**.

### Warehouses and racks in the browser (Prompt 1.8)

**Not yet walked through in a browser.** Everything below is what the screens implement, checked by tests and by a build served at `http://localhost`; nobody has yet confirmed it by eye, so treat a difference as a finding and report it. After upgrading, sign in again (permissions are read at login).

1. **Open Master Data > Gudang.** The list shows seeded warehouses (at least "Gudang Utama" per company). It says "Belum ada gudang." on a fresh installation and offers **Gudang baru**. Press it: a dialog opens with **Nama**, **Kepala gudang** (optional), and an **Aktif** switch. Type a name and press **Simpan**. The dialog closes and "Gudang … disimpan." shows once above the list.
2. **Type the same warehouse name again.** The dialog stays open and "Nama gudang sudah terdaftar. Pakai nama lain." appears under the name field.
3. **Open Master Data > Rak.** The list shows racks (some may have been copied from the old free-text rack names by the migration). It says "Belum ada rak." on a fresh installation and offers **Rak baru**. Press it: a dialog opens with **Nama** and an **Aktif** switch — no warehouse field. Type a name and press **Simpan**.
4. **Open a product > Ubah.** In **Detail**, **Rak** is now a select of the rack master, not a text box. Pick a rack from the list; only active racks plus the product's current one are offered. The **+** next to it creates a rack without leaving the form and selects it; the product is not saved by that.
5. **Open the product list.** **Filter** has a **Rak** field (only if you may read racks), and the table settings can turn on a **Rak** column; **Ekspor CSV** has it always.
6. **Sign in as a user who has only `ms.product.read`.** A product still opens and shows its rack as a value; **Ubah** and the **+** buttons are not there. A user who has `ms.product.write` but not `ms.rack.read` sees an error with **Coba lagi** on the create and edit screens, because the rack select cannot be filled.

### Goods receipt in the browser (Prompt 2.3)

The database gets `purchase_goods_receipts` (one row per receipt), `purchase_goods_receipt_lines`, and `purchase_goods_receipt_sequences` (the monthly number counter). `make dev-up` applies the `20270101...` migrations. A receipt was saved from the browser on 2027-01-01 against a copy of the dev database: the document, the stock, and the journal agreed. Use invented data: a saved receipt stays in the books, even when cancelled.

1. **Prepare.** You need a supplier (Master Data > Kontak, or the "+" next to Pemasok) and a product with its units. For PPN, give the product a tax rule; "Pengaturan > Umum > Pajak" preselects one for new products.
2. **Open Pembelian > Penerimaan barang > Penerimaan barang baru.** Choose the supplier by typing its name. Dates are today; they may be up to a year earlier, never later.
3. **Add a product** in "Pilih produk" under the table (arrows and Enter). Fill the expiry date and batch number (only for a product tracked per batch), quantity, unit, and the price of one unit. Enter goes to the next field.
4. **Payment.** "Kredit" needs the tempo in days and shows the due date; "Tunai" is paid from Kas at once.
5. **Check the totals.** The invoice discount is taken before PPN; "Biaya lainnya" and "Cashback" are shared over the lines' cost. PPN is filled in; type it only if the supplier rounded differently (at most Rp 100).
6. **Save** and confirm. The detail page shows the number `PB/YYYY/MM/NNNNN`, and the stock and the journal are recorded.

**Cancel a wrong receipt (Prompt 2.7).** Not yet run in a browser or against the dev stack.

1. Open the receipt and press **Batalkan penerimaan** (needs `purchase.receipt.cancel`; Administrator has it).
2. Write why, and confirm. The badge turns to "Dibatalkan", a "Pembatalan" card shows the reason, who, and when, and the list shows the same badge and reason.
3. Nothing is erased: the stock book gets opposite movements and the ledger a reversing journal, both dated today. To see them (not yet run):

```sh
$ make dc CMD='exec postgres psql -U apotekerza -d db_apotekerza_dev -c "select reason, quantity, value_amount, movement_date from stock_movements order by id"'
```

Cancelling a cash receipt puts the money back into Kas in the books, so do it only when the supplier has returned it. A receipt whose stock has moved cannot be cancelled.

Leaving the form keeps a draft in this browser; opening it again asks "Lanjutkan" or "Buang".

| If you see | Why |
|---|---|
| The old screen after `make dev-up` | The browser kept the page: press Cmd+Shift+R |
| "Tanpa PPN" on a line | The product has no tax rule |
| `WAREHOUSE_NOT_FOUND` | The chosen warehouse was deactivated: reload and choose again |
| "Sebagian stok dari penerimaan ini sudah dipakai" | `STOCK_ALREADY_USED`: some of its stock was sold or used, so it cannot be cancelled |
| "Penerimaan barang ini sudah dibatalkan" | Someone cancelled it already: reload the page |

### POS sale in the browser (Prompt 2.4)

The database gets `pos_sales`, `pos_sale_lines`, `pos_sale_payments`, and `pos_sale_sequences` (the monthly number counter). `make dev-up` applies the `20270102...` migrations. **Not yet run** in a browser or against the dev stack. Use invented data: a sale cannot be cancelled yet.

1. **Prepare.** A product that is sold, is not a prescription or controlled drug, has a selling price for its unit, and has stock (receive it first).
2. **Open Penjualan > Kasir.** The cursor is in the search. Type a name, SKU, or barcode and choose with the arrows and Enter. The smallest unit is added with quantity 1; picking it again adds one.
3. Change the unit or quantity; Enter goes back to the search. Each line shows the price and the stock that can be sold. "Bayar" stays off while a line is short of stock, needs a prescription, or is not sold.
4. **Press F2.** Type the money received, or use "Uang pas" or a round amount, and save. The invoice number `PJ/YYYY/MM/NNNNN` and the change stay on screen.
5. **Penjualan > Daftar penjualan** lists the sales; open one to see its lines.

No PPN is charged: the app treats the pharmacy as non-PKP (`docs/adr/0012-ppn-pkp-and-non-pkp.md`). To see what a sale did to the books (not yet run):

```sh
$ make dc CMD='exec postgres psql -U apotekerza -d db_apotekerza_dev -c "select e.source_type, e.document_number, a.name, l.debit_amount, l.credit_amount from account_journal_entries e join account_journal_lines l on l.journal_entry_id = e.id join account_accounts a on a.id = l.account_id order by e.document_number, l.line_no"'
```

| If you see | Why |
|---|---|
| "Obat ini memerlukan resep dan belum bisa dijual di kasir." | A prescription or controlled drug; prescriptions are a later phase |
| "Harga sudah berubah. Periksa total lalu simpan lagi." | A price changed after the total was shown |
| "Ada produk yang belum punya harga jual untuk satuannya." | Give that unit a selling price in the product |

### The shell after the design migration (Prompt 1.6, step 1)

**Looked at in a test browser with a mocked session on 2026-12-02 (not against the real API); the walk-through with the real data is still yours.** The sidebar is a light panel with the logo as it is, small capital group headings, and the blue of the primary buttons on the selected item; there is no coloured stripe along the top edge. The menu has three groups, **Dashboard** (today only "Ringkasan"), **Identitas**, and **Master Data**; each group has a chevron and opens or closes when you click its heading, and **all of them can be open at the same time**. The heading never changes the screen. The group of the screen you are on is open when you arrive, and the open groups are remembered in this browser. The current item has a pale blue background, bold text, and its bar on the left, its icon, and its label in the same blue as the primary buttons; hovering an item or a heading tints it pink. The first version of this shell was a full blue frame; it was replaced the same day after a design review (`docs/branding.md`, interface rule 3, says why).

The first button of the top bar (`«` / `»`) collapses the sidebar to a 72 px icon rail and opens it again; it stays in the same place in both states, and the width changes smoothly. In the rail every group is one icon, with a hairline between groups, and pointing at an icon opens a small panel next to it with the name of the group and its screens (Esc closes it). The choice is remembered in this browser, so the rail stays collapsed after a reload. If the browser blocks storage, the sidebar simply opens expanded with the current group open. The sidebar has no user area: your account is in the top bar. The header of the sidebar shows the logo and **Apotek Erza** in large letters, without a tagline.

On a phone (below the `md` breakpoint, 768 px; the sidebar is a fixed side panel from that width up) the collapsed sidebar is a slim top bar with the logo and the toggle; the icon rail appears only on wider screens. Both were looked at in a test browser with a mocked session on 2026-12-02 (not against the real API).

### Top bar and account menu (2026-12-02)

**Looked at in a test browser with a mocked session (not against the real API).** From a 768 px wide window up, a bar stays at the top of the content. On the left it says where you are (for example **Master Data / Produk**, and the same on the new, detail, and edit screens of that menu entry). Both names are links: **Master Data** opens the first screen of that group, and **Produk** opens the list (on the list itself it is the current page). The sidebar and the top bar are fixed to the window: when you scroll a long page, or pull it past its top or bottom edge so the browser bounces, only the content moves. On the right is your account: your initial and name open a panel with your name and username, **Ubah kata sandi**, and **Keluar** (red). Press Esc, click elsewhere, or open another screen to close it; Esc puts the focus back on the button. The sidebar no longer has a user area at the bottom. On a phone the initial alone sits in the top bar beside the menu button. Without the permission `id.session.write`, **Ubah kata sandi** is not shown.

### Shared UI blocks after the migration (Prompt 1.6, step 2)

**Not yet run in a browser.** All shared components now use the interface tokens from `src/index.css`:

- **Cards, table containers, dialogs** have `rounded-2xl` (16 px), a 1 px `line` border, and a very light shadow.
- **Controls** (buttons, inputs, selects, badges) have `rounded-lg` (8 px).
- **Primary buttons** are `brand-blue-dark` with a white label; **ghost/tab/list-option hover** uses `brand-pink-tint` with `ink` text; **selected segments and confirm buttons** use `brand-green-soft` with `ink` text.
- **Badges** use the tints: success = `brand-green-tint` with `brand-green-dark` text, accent = `brand-pink-tint` with `brand-pink-dark`, danger stays `danger-soft` with `danger` text.
- **Info alerts** use `brand-blue-tint` with `ink` text; warning and danger alerts unchanged.
- All colours come from the Tailwind `@theme` tokens in `src/index.css`; `make check-design` rejects any literal or accent-only colour used as text.

### Forms and lists after the design review (2026-12-02)

*For Produk, the 2026-12-04 layout above replaces the old tab names in the bullets below; Kontak, Aturan pajak, Pengguna and Grup akses still follow them.*

**Looked at in a test browser with a mocked session and invented products (not against the real API); the walk-through with real data is still yours.** Open **Master Data → Produk** and **Produk baru**:

- **List:** the everyday columns at first. The table settings icon inside the search box opens a checklist of the others (SKU, Barcode, Kategori, Satuan terkecil, Harga pokok acuan, HET, Stok minimum, Dibuat, Diubah oleh); close it with **Selesai**, Esc, or a click outside, and **Kembalikan bawaan** undoes your choice. The header stays on screen while you scroll the rows. **Ekspor CSV** still has every column.
- **Form:** the title and the tabs stay at the top of the window while you scroll; **Batal**, **Simpan**, and **Belum disimpan** (only when you changed something) are in the title row. Press **Simpan** with an empty name: the first tab with an error shows a number and opens; the identity fields are above the tabs. The arrow keys, Home, and End move between tabs.
- **Price calculator:** on **Satuan & harga** of **Produk baru**, switch **Lihat margin** on, type a cost (say 1000) and a **% Margin** of 25: the selling price becomes `1.333,33` and **% Markup** `33,33`. Change the price, the margin, or the markup and the other two follow. Only the selling price is saved.
- **Jenis:** a row of choices (Obat, Alat kesehatan, Barang umum; Jasa is shown dimmed) instead of a drop-down.
- **Buttons:** **Ubah** in a list row is a small outlined button with a pencil; on a detail page it is the blue button with the pencil.
- **No.:** every list (Produk, Kontak, Aturan pajak, Pengguna, Grup akses) starts with a **No.** column that counts the rows you see from 1; after a search or filter it counts again from 1. In **Produk**, **No.** and **Nama** stay at the left when you scroll sideways. It is not in the CSV file.
- **Table settings:** every column is listed (the name and **Aksi** are ticked and locked), with **Pilih semua** on top. With every column on, the **Aksi** column stays at the right edge while you scroll sideways.
- **Wide list:** turn on every column in the table settings: the table scrolls sideways inside its frame, each cell stays on one line, and the **Nama** column stays in place.
- **After saving:** **Simpan** on a new or edited product returns you to the list with a green message ("Produk … disimpan.") you can close.
- **Sidebar:** from a 768 px wide window up (a half-width window or a zoomed laptop screen included) it never moves: only the content area scrolls.
- **Amounts:** in **Produk baru**, type `12500` in a price field: it shows `Rp 12.500` as you type and `12.500,00` when you leave the field. The comma starts the decimals (`5000,5` becomes `5.000,50`). The form sends `12500.00`.
- **Wide window:** from 1280 px the history panel sits beside the product form; the identity fields stay full width.
- **Units:** each unit is chosen from the unit master with its factor and its own selling price on the same row, and says what the factor means ("1 Strip = 10 Tablet"). A trash icon removes a unit.
- **Settings:** **Lacak per batch**, **Dijual**, and **Memerlukan resep** are switches. **Indikasi** and **Catatan lainnya** are multi-line boxes.
- **Detail page:** opens the same tabs as a record (values with a hairline, not greyed boxes), with a back arrow before the title.
- **Closing the tab** with unsaved changes asks the browser to confirm.
- **Every other form** (Kontak, Aturan pajak, Pengguna, Grup akses, Apotek, Ubah kata sandi) now looks and works the same: a back arrow before the title, **Batal** and **Simpan** in the title row, red * on required fields, switches for **Aktif**, and under each field a small line with an information icon (the rule) or a warning icon (the error).
- **Buttons:** every "… baru" button has a plus, **Ubah** a pencil, **Lihat** an eye (the built-in Administrator group), **Ekspor CSV** and **Cetak** their own icons. **Atur ulang kata sandi** in the dialog is red, because it ends every session of that user.
- **Other masters:** Kontak, Aturan pajak, Pengguna, and Grup akses also return to their list with a green message after saving, and their history shows who changed them and when.
- **Phone (below 768 px):** the sidebar is a bar at the top with a menu button; the menu opens as a panel and closes when you choose a screen or press Esc.
- **Sizes:** inputs, selects, and buttons are 32 px high with a mouse (44 px on a phone); the primary button darkens a little on hover instead of turning light blue.
- Run `pnpm exec vitest run` in `apps/web` (about 290 tests at the time of writing) to check the blocks `Tabs`, `FormToolbar`, `ColumnPicker`, and `useColumnVisibility`.

### UI polish after the design review (2026-12-03)

**Looked at in a test browser with a mocked API and invented data (not against the real API, not on a touch device); the walk-through with real data is still yours.** Open the app and check:

- **Density:** text is 13 px, controls 32 px, table rows 40 px; a list shows more rows without scrolling.
- **List toolbar:** one row: the search box (the table settings icon is inside it), a **Filter** button with the number of active filters (it opens a dialog, closes with **Selesai**), and the active filters as chips under the row. Every list (Produk, Kontak, Pengguna, Grup akses, Aturan pajak) has a frozen header, a pager with 10, 20, 50, 100, or 200 rows per page, and fills the height of the window.
- **Headers:** a back arrow before the title on new, detail, and edit screens; the crumbs in the top bar end at the open screen (`Master Data / Produk / Produk baru`); no sentence under the title and no created/changed line. The Dashboard page is titled **Ringkasan**; the company is **Perusahaan** everywhere.
- **Form buttons:** in a form without tabs, **Batal** and **Simpan** are in the title row; on the product form the title, the buttons, and the tabs stay on top while you scroll; on a phone (below 768 px) the buttons are a bar at the bottom of the screen.
- **Numbers:** open a product with a stored minimum stock `5.0000`: the field says `5`, and the history says `5` too, never `5.0000` (it used to read as five thousand).
- **View mode:** a record you may only read shows its values with a hairline under each, a muted label, and no red marks, on every screen (Produk, Kontak, Aturan pajak, Pengguna, Perusahaan).
- **History:** the **Riwayat** panel has Indonesian field names and values ("Stok minimum: 1 → 5"); on an edit screen it shows only the latest 5 changes.
- **Contact:** the phone accepts digits only, starts with `08`, 10 to 13 digits; the email must look like `nama@contoh.id`. The API checks the same.
- **Sidebar:** the width changes smoothly; the collapse button is the first control of the top bar and does not move; in the rail, point at an icon to open the list of the group's screens; **Apotek Erza** is large beside the logo.
- **Product list:** the SKU is a small grey line under the product name; the SKU column is off at first.
- **Own password:** account menu → **Ubah kata sandi** opens a dialog (no page). A wrong current password shows "Kata sandi saat ini salah." under the field and the dialog stays open; a correct one says other devices were signed out. Resetting a user's password from the user detail screen does the same.
- **Browser tab:** the favicon is the company mark.
- **Try it with many rows (local only):** `scripts/sample-data.sql` and `scripts/sample-data-remove.sql` (git-ignored, every file starts with `sample-`) add and remove 500 products and 100 contacts in the **local** dev database; never run them against staging or production. The sample rows have no history, because they were inserted by SQL.

### Font: Inter bundled (Prompt 1.6, step 3)

**Not yet run in a browser.** The app now bundles Inter (weights 400, 600, 700, Latin subset only) via `@fontsource/inter`, imported once in the app entry. The CSS token `--font-sans` already listed Inter first; the build now emits the font files, so no runtime fetch occurs. Tabular figures are used for money, quantity, and date columns (`tabular-nums`). One size scale and one spacing/density scale are recorded in `docs/design-system.md` (see above).

### Dashboard cards and load bar (Prompt 1.6, step 4)

**Checked in a test browser with a mocked session (not against the real API).** The four card kinds from `docs/branding.md` (growth, hero, mini, transaction summary) and the 6 px load bar exist as shared components in `shared/dashboard/`, each with Vitest tests. The Dashboard page does **not** use them yet: it shows only what exists today, a welcome line and one short note. It has no shortcuts: the sidebar is the only navigation, because Dashboard is a menu group that will hold more screens. Placeholder cards and demo load bars were removed on review, because a card with a made-up title or a made-up bar value looks like a feature that does not exist. The cards appear on the Dashboard when real figures exist (Phases 2 to 6).

A bug found in that review: the load bar built its height as a class name at run time (`h-[${height}px]`), which Tailwind cannot see, so the bar had no height. The height is now an inline style, and a test asserts it.

Run the front-end checks with `pnpm --filter @apotekerza/web test` and `make check`; the full gate also runs `make check-docs-diff` and `make check-design` before a PR.

## 11. Staging and production environments

One compose file, three environments. Each environment has its own Compose **project name**, so its containers and its database volume are separate.

| Environment | Command | Compose project | Env file | Compose files | Database |
|---|---|---|---|---|---|
| dev (your machine) | `make dev-up` | `deploy` | none (defaults) | base | `db_apotekerza_dev` |
| staging (your machine) | `make stg-up` | `apotekerza-stg` | `deploy/.env.stg` | base | `db_apotekerza_stg` |
| production (the server) | `make prod-up` | `apotekerza-prod` | `deploy/.env` on the server | base + prod | `db_apotekerza_prod` |

Set up **staging** on your machine:

```sh
$ cp deploy/.env.stg.example deploy/.env.stg
$ openssl rand -hex 32          # paste the output as POSTGRES_PASSWORD in deploy/.env.stg
$ make stg-up
$ curl -i http://localhost/api/v1/health
$ make stg-down                 # when you are done
```

Staging also listens on ports 80 and 443, so stop the dev stack (`make dev-down`) before `make stg-up`.

Set up **production** on the server (never on a laptop):

```sh
$ cp deploy/.env.prod.example deploy/.env
$ nano deploy/.env              # set APP_DOMAIN (DNS must already point here) and the passwords
$ make prod-up
```

The production override refuses to start if `POSTGRES_DB`, `POSTGRES_USER`, `POSTGRES_PASSWORD`, or `APP_DOMAIN` is missing. Caddy then obtains a TLS certificate for `APP_DOMAIN` automatically, so ports 80 and 443 must be open.

Rules that keep you out of trouble:

- **Real `.env*` files are never committed.** `.gitignore` ignores them, and `.dockerignore` keeps them out of image builds. Only the `*.example` templates are in git.
- **A different password for every environment.** Use letters and digits only (`openssl rand -hex 32`): the password is placed in a connection URL, where characters like `/ + = :` would break it.
- **`POSTGRES_DB` is read only when the Postgres volume is first created.** Changing it later does not rename an existing database. Rename with `ALTER DATABASE`, or start from a new volume.
- **Never copy production data into staging or dev** without anonymising it: it contains patient data.

Create the first Administrator in an environment by adding `ENV=` to the same command:

```sh
$ make dc ENV=stg CMD="exec -e CREATEADMIN_PASSWORD='...' backend /app/createadmin -username admin"
```

## 12. Your daily workflow

```text
git checkout -b <type>/<short-description>  one branch per vertical slice, e.g. feat/inventory-batches
  ... change code and docs ...
make check                                   must pass
git commit                                   Conventional Commits, in English
git push, open a pull request                you push; the AI never pushes
```

Commit messages look like `feat(inventory): add FEFO allocation` or `fix(identity): protect last administrator`.

**Add an endpoint** (the order matters, because the spec comes first):

1. Edit `api/openapi.yaml`: path, `operationId`, schemas, and `x-permission`.
2. `make gen`.
3. Implement the new method of the generated interface: handler (thin), then the use case in `app/`.
4. If it introduces a new permission, add a migration that grants it to the `Administrator` group (permissions are data, not synced at startup).
5. Write the tests, then `make check`.

**Change the database** with an add-only goose migration: `apps/backend/migrations/<timestamp>_<module>_<description>.sql`. Never edit a migration that already exists. Names of tables, columns, constraints, and indexes follow `docs/conventions/naming.md` (section 2).

**Work with the AI.** The repository is set up for OpenCode:

- `AGENTS.md` is the canonical rule file; `docs/` holds the decisions.
- `.opencode/skills/` has procedures for repeatable tasks (`add-module`, `add-endpoint`, `add-migration`, `post-journal`, `stock-movement`, `write-adr`, `review-change`).
- **Teaching mode:** the AI explains its plan in small steps and waits for your OK before it writes code or tables.
- `source/start-setup.md` holds the phased prompts, from Phase 0 to Phase 8, with a progress table at the top.
- The AI never runs `git push` and asks before committing.
- **Closing a phase:** when a phase or numbered prompt ends, the AI also updates this guide and the module documents before the pull request (`docs/README.md`, "Closing a phase"). `make check-docs-diff` fails if a prompt is marked done without a change to `source/learn.md`.

When a decision changes, update the ADR in `docs/adr/` (they are living documents with a change log), not just the code.

## 13. Troubleshooting

| Symptom | Cause and fix |
|---|---|
| `bind: address already in use` on `make dev-up` | Port 80 or 443 is taken (often by another stack). Find it with `lsof -nP -iTCP:80 -sTCP:LISTEN` and stop it. |
| `migrate` exits with `database "db_apotekerza_dev" does not exist` | The Postgres volume was created earlier under another database name. Rename it: `make dc CMD='exec postgres psql -U apotekerza -d postgres -c "ALTER DATABASE <old> RENAME TO db_apotekerza_dev"'` (only if the old database is empty or you are sure), or start from a new volume. |
| `backend` is not `healthy` | `make dc CMD="logs backend"`. A wrong `DATABASE_URL` or a failed migration shows up there. |
| `make dc` says `Missing deploy/.env.stg` | Copy `deploy/.env.stg.example` to `deploy/.env.stg` and fill in the password. |
| `Generated code is out of sync` from `make check` | Run `make gen` and commit the result. |
| `make test-integration` cannot start a container | Docker Desktop is not running. |
| `Error: ... unexpected container status "created"` | Run the tests through `make test-integration`; it passes `-p 1` so packages do not race for containers. |
| `make check-naming` rejects a file | Add the role prefix (`model_`, `service_`, `handler_`, `mapper_`, `repo_`, `query_`, `job_`) or fix the test suffix (`_test.go`). The message names the rule. |
| `lint` reports an import from another module's `domain/`, `app/`, `httpapi/`, or `store/` | Modules may import each other only through `module.go` (ADR-0001). Call the public interface instead. |
| Login works in Chrome but not in Safari on `localhost` | Safari does not send `Secure` cookies over plain `http`. Use Chrome. |
| `SESSION_EXPIRED` right after login with curl | You forgot `-b cookies.txt` (send) or `-c cookies.txt` (save) on the matching command. |
| The first build is very slow | Go modules and pnpm packages are downloaded once; later builds use the Docker cache. |

## 14. Command cheat sheet

```sh
# Quality
make check                 # the gate: naming + docs + design + generated code + lint + unit tests
make check-naming          # file naming rules only
make check-docs            # documents match the code
make check-docs-diff       # also: changed code must come with its document (before a PR)
make check-design          # UI rules: no colour literals outside index.css, accent colours not as text
make lint                  # go vet, golangci-lint, ESLint
make test                  # unit tests (Go + web)
make test-integration      # Go tests on a real PostgreSQL (Docker)
make test-e2e              # Playwright smoke tests (identity test needs E2E_USERNAME/E2E_PASSWORD)
make gen                   # regenerate code from the spec and SQL
make gen-check             # fail if generated code is out of sync with git

# Docker, development
make dev-up                # build and start the dev stack
make dev-down              # stop it (data kept)
make dc CMD="ps"           # any docker compose command; ENV=dev|stg|prod
make dc CMD="logs -f backend"
make dc CMD='exec postgres psql -U apotekerza -d db_apotekerza_dev'

# Docker, other environments
make stg-up / make stg-down        # staging on this machine (deploy/.env.stg)
make prod-up / make prod-down      # production, on the server (deploy/.env)

# Versions and releases (docs/runbooks/release.md)
make version                        # the version a build gets, e.g. v0.1.0 or v0.1.0-3-g<hash>
make version-exact                  # fails unless HEAD is exactly a release tag and the tree is clean
make release-check VERSION=0.1.0    # gate before you tag, on main; never tags or pushes

# API
curl -i http://localhost/api/v1/health
curl -s -c cookies.txt -H 'Content-Type: application/json' -d '{"username":"...","password":"..."}' http://localhost/api/v1/id/login
curl -s -b cookies.txt http://localhost/api/v1/id/me
```

## How a release is made

There is no CI server: the gates are `make` targets you run yourself. Work goes branch, `make check`, pull request, merge. A release is a `chore(release): vX.Y.Z` pull request, then `make release-check VERSION=X.Y.Z` on `main`, then your own `git tag` and `git push`, then staging (`make stg-up`) and production (`make prod-up`). The exact steps are in `docs/runbooks/release.md`. The first release is `v0.1.0` (2026-12-30).

## Where to go next

- Build the next phase: Phase 1 is done and released as `v0.1.0`. Stock movements will record a warehouse (ADR-0004). Phase 2 has started: finance can post and reverse journals (Prompt 2.1, PR #46). Inventory can receive stock and issue it first expired first out (Prompt 2.2, PR #48). The goods receipt is built (Prompt 2.3) and can be cancelled (Prompt 2.7, PR #52). A cash sale works at the cashier (Prompt 2.4, PR #53). Next are Prompt 2.5, the end-to-end test, and Prompt 2.6, document history, in `source/start-setup.md`.
- Understand a decision: `docs/adr/`.
- Learn a module: `docs/modules/<module>.md`.
- Look up an Indonesian pharmacy term: `docs/glossary.md`.
