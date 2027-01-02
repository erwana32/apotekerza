# Module: identity

Users, sessions, access groups, permissions, and the audit trail.

- **Status:** Stable (backend done in Phases 1.2 and 1.2b, screens done in Phase 1.3c; the Phase 1 exit criteria were met on 2026-12-30)
- **Depends on:** none
- **Table prefix:** `id_` (one schema, ADR-0001). The tables were created as `identity_*` and renamed to `id_*` by `20261203090000_platform_rename_table_prefixes.sql` (2026-12-03), together with their constraints, indexes, the audit-log trigger, and its function

## Responsibilities

- Authentication: password login, cookie sessions (`HttpOnly`, `Secure`, `SameSite`), argon2id password hashing, password change (own) and reset (Administrator), logout, session expiry.
- Authorisation: permissions `<code>.<resource>.<action>`; access groups = named sets of permissions; a user can hold several groups, permissions are the union.
- Audit trail: append-only record of who did what and when for patient-data access, corrections, and Administrator actions. Stock movements and journals write no audit event of their own: they record who and when themselves, and the document that causes them audits its action (decided by the developer on 2026-12-31). Never stores personal data contents, only references. It also feeds the per-document history shown on every document page (ADR-0010).

## Records are master records, not documents

Users, access groups, and sessions are **not** documents. ADR-0010's lifecycle (`draft` → `confirmed`/`posted` → `cancelled`) and server-assigned document numbers apply to transactional documents only. Identity records are edited in place while active and **deactivated** (`is_active = false`) instead of deleted, so history and foreign keys stay intact. See the Change log of ADR-0010.

## Tables

All tables live in the single `public` schema with the `id_` prefix (ADR-0001). Migration: `20261126120000_identity_create_tables.sql`; `created_by` and `updated_by` were added to `id_users` and `id_access_groups` by `20261201124000_identity_add_created_by_updated_by.sql`.

`id_users` and `id_access_groups` carry `created_by` and `updated_by` (nullable `uuid` FK to `id_users(id)` `ON DELETE RESTRICT`, no index), set by the service from the request session on create (`created_by = updated_by`) and on update (`updated_by` only). They are the counterpart of Odoo's `create_uid`/`write_uid`: lists and detail screens show "Dibuat oleh"/"Diubah oleh" from them, and the API returns `{id, displayName}` or omits them when NULL. `NULL` means a system action (the builtin seed or `cmd/createadmin`) or a row written before the columns existed. The full history is still `id_audit_log` (ADR-0010). The link tables, sessions, and the append-only audit log do not carry these columns. The finance tables also point to `id_users` with `ON DELETE RESTRICT` (`account_accounts.created_by` and `updated_by`, `account_journal_entries.posted_by`; `docs/modules/finance.md`).

| Table | Purpose | Notes |
|---|---|---|
| `id_users` | Login accounts | Carries `company_id` (the user's company). `username` is unique across the installation (login is typed before any company is known, as in Odoo), stored lowercase (`CHECK` + unique index). `password_hash` holds a self-describing argon2id string. `is_active` replaces delete. |
| `id_access_groups` | Named sets of permissions | **Global**: no `company_id`, `name` unique (as Odoo's groups). `is_builtin` marks the seeded `Administrator` group, which the UI must not delete. |
| `id_group_permissions` | Permissions granted to a group | PK `(access_group_id, permission)`. One row per permission string from the registry. |
| `id_user_groups` | Group membership | PK `(user_id, access_group_id)`; a user's permissions are the union over their groups. |
| `id_sessions` | Login sessions | Stores only the SHA-256 of the cookie token (`token_hash`, 32 bytes), so a database read cannot be replayed. `expires_at` and `revoked_at`. |
| `id_audit_log` | Audit trail and per-document history | **Append-only**, enforced by a trigger rejecting `UPDATE`/`DELETE` (SQLSTATE `23001`), the same rule as the ledger (ADR-0004). |

### `id_audit_log` event shape

| Column | Meaning |
|---|---|
| `actor_user_id` | Who acted; `NULL` for system actions such as migrations. |
| `action` | Stable verb: `create`, `update`, `deactivate`, `login`, `logout`, and later `confirm`, `post`, `cancel`. |
| `entity` | Type of record, e.g. `user`, `access_group`, `goods_receipt`, `sale`. |
| `entity_id` | The record or document this event belongs to; the history page reads by `(entity, entity_id)`. |
| `changes` | `jsonb` of field → `{from, to}` **references only**; never personal-data contents (hard rule 10). |

An `update` records `name`, `isActive`, and `displayName` as a plain `{from, to}`, and `permissions` (access groups) and `groupIds` (users) as `{from, to}` **lists of references**, sorted and present only when the set actually changed. An update that changes nothing still writes one event with an empty `changes` document.

The audit log carries `company_id` (the company whose record the event concerns), because history is read per company. Link tables (`id_group_permissions`, `id_user_groups`) and `id_sessions` carry no scope column; they inherit it through their foreign keys.

## Seeding

- The built-in **Administrator** group is global (no company), so its seed needs no company id. It is seeded by migration `20261126121000_identity_seed_administrator.sql` with `is_builtin = true`.
- Its permissions are seeded per migration, one row per `x-permission` in `api/openapi.yaml`. Permissions are data, so they are recorded by migration rather than synced at startup: every migration that adds an endpoint with a new permission also grants it to Administrator.
- **No user is seeded.** The first Administrator requires a real password, so it is created by a command (`cmd/createadmin`), never by a default credential. The password is read from `CREATEADMIN_PASSWORD` so it never appears in the process list or in shell history:

  ```sh
  CREATEADMIN_PASSWORD='...' go run ./cmd/createadmin -username admin
  ```

  In the Docker stack the same binary is in the backend image (`Dockerfile.backend`), and `DATABASE_URL` is already set in that container:

  ```sh
  # production, on the server
  docker compose -p apotekerza-prod --env-file deploy/.env \
    -f deploy/docker-compose.yml -f deploy/docker-compose.prod.yml \
    exec -e CREATEADMIN_PASSWORD='...' backend /app/createadmin -username admin

  # staging, on a laptop
  docker compose -p apotekerza-stg --env-file deploy/.env.stg -f deploy/docker-compose.yml \
    exec -e CREATEADMIN_PASSWORD='...' backend /app/createadmin -username admin
  ```

  `-company` defaults to the fixed first-pharmacy id (`ids.DefaultCompanyID`) and is only needed for a branch company. `createadmin` checks that the company row exists and fails with a repair hint if it does not.

  It joins the builtin `Administrator` group, which already holds every permission from migration `20261127100000_identity_seed_endpoint_permissions.sql`.

## Endpoints

Every operation declares `x-permission` in `api/openapi.yaml`; `Login` and the health probe are the only `x-public: true` ones. The guard (`httpapi/handler_guard.go`) is a generated strict middleware, so it sees each `operationId` and runs before the handler: an endpoint added to the spec cannot be served unguarded, and an operation that declares no permission is denied rather than served open.

| Operation | Route | Permission |
|---|---|---|
| `Login` | `POST /api/v1/id/login` | public, sets the session cookie |
| `Logout` | `POST /api/v1/id/logout` | `id.session.write` |
| `GetMe` | `GET /api/v1/id/me` | `id.user.read` |
| `ChangeOwnPassword` | `POST /api/v1/id/me/password` | `id.session.write` |
| `ListUsers`, `GetUser` | `GET /api/v1/id/users[/{userId}]` | `id.user.read` |
| `CreateUser` | `POST /api/v1/id/users` | `id.user.write` |
| `UpdateUser` | `PATCH /api/v1/id/users/{userId}` | `id.user.write` |
| `ResetUserPassword` | `POST /api/v1/id/users/{userId}/password` | `id.user.write` |
| `ListAccessGroups`, `GetAccessGroup` | `GET /api/v1/id/access-groups[/{accessGroupId}]` | `id.group.read` |
| `CreateAccessGroup` | `POST /api/v1/id/access-groups` | `id.group.write` |
| `UpdateAccessGroup` | `PATCH /api/v1/id/access-groups/{accessGroupId}` | `id.group.write` |
| `ListPermissions` | `GET /api/v1/id/permissions` | `id.group.read` |
| `ListAuditEvents` | `GET /api/v1/id/audit-events` | `id.audit.read` |

List endpoints are keyset-paginated: the response carries an opaque base64url `nextCursor` and the request takes `limit` plus `cursor` (see `api/AGENTS.md`). Users and groups are ordered and paged by `username`/`name`; audit events by `id DESC`, because timestamps can tie inside one transaction and UUIDv7 ids are time-ordered.

**The last Administrator is protected.** An `UpdateUser` that would leave no *active* user in an *active* builtin group (deactivating the only Administrator, or removing the group from them) is refused with `LAST_ADMINISTRATOR` and rolled back, because nobody could repair the installation through the UI. The check locks the builtin group rows for the transaction, so two concurrent updates cannot each remove a different Administrator. When no Administrator exists yet (before `createadmin` has run) there is nothing to protect and updates are not blocked.

**Login timing.** An unknown username runs the same argon2id work as a known one (`domain.BurnPasswordCheck` against a throwaway hash made with the current parameters), so response time does not reveal which usernames exist. Together with the single `INVALID_CREDENTIALS` code, the endpoint does not enumerate users. `CurrentSession` separates an unknown, revoked, or expired token (`SESSION_EXPIRED`, 401) from an infrastructure failure (`INTERNAL_ERROR`, 500), so a database outage is not shown to every user as "logged out".

**Password change and reset.** `ChangeOwnPassword` verifies the current password with the same argon2id work and the same `INVALID_CREDENTIALS` answer as login, so a wrong current password cannot be told apart from a wrong login. It stores the new hash, revokes every *other* session of the user, and keeps the session that made the change, so the browser stays signed in while other devices are signed out. `ResetUserPassword` is an Administrator action: it stores a new password and revokes *every* session of the target user, including a session the Administrator holds for that same account. Both enforce the 8-character minimum (`VALIDATION_FAILED` names `newPassword`), hash with argon2id, and record an audit event (`action = update`, `entity = user`) whose `changes` names the field only — never the password or its hash.

A user is **deactivated**, never deleted. Deactivating a user also revokes every live session, so an old cookie stops working immediately. The built-in `Administrator` group cannot be renamed, deactivated, or stripped of permissions (`BUILTIN_GROUP_IMMUTABLE`): renaming it silently would weaken the only account that can repair the installation.

## Version 1 behaviour

- One built-in group "Administrator" with all permissions (seeded). The Administrator creates further groups and users in the UI. Roles beyond Administrator are created by the Administrator later, so permissions must be listed in a registry each module contributes to.
- The permission registry is the list of all `x-permission` values in `api/openapi.yaml`, read from the embedded spec (`embedded-spec: true` in `oapi-codegen.yaml`) at startup. The same data drives `ListPermissions` and the guard, so the registry and the checks cannot drift.
- `TestPermissionRegistry_ReadsEveryXPemissionFromSpec` (`service_permission_registry_test.go`) lists every permission by hand, so it changes in the same change as any new `x-permission`; a missing or extra entry fails it. Updated on 2026-12-30 for `ms.setting.read|write` and on 2026-12-05 for `ms.rack.read|write` and `ms.warehouse.read|write` (Prompt 1.8). The generated `store/gen/models.gen.go` of this module also changes whenever any module adds a table, because sqlc writes one model per table of the shared schema; that is not a change of identity behaviour (latest: the `purchase_goods_receipts` tables, 2027-01-01). The same test now also lists `purchase.receipt.read|write|cancel`. Cancelling a receipt writes one event with entity `goods_receipt` and action `cancel`, and added columns that again changed the generated models without changing identity behaviour (2027-01-01). The test also lists `pos.sale.create` and `pos.sale.read`; a sale writes one event with entity `sale` and action `create`, and the sale and PPN snapshot tables changed the generated models too (2027-01-02).
- A group may only be granted a permission that exists in the registry (`UNKNOWN_PERMISSION`), so a typo cannot create a dead permission that no endpoint checks.
- The company is single in version 1: no per-company scoping of roles.

## Public interface (`module.go`)

`Authenticate(ctx, token)`, `CurrentUser(session)`, `HasPermission(session, permission)`, `RecordAudit(ctx, event)`, `RecordAuditTx(ctx, tx, event)`. Another module posts its history with `RecordAudit`; when it already holds a transaction, it uses `RecordAuditTx` through this package, so the change and its history commit together. `SessionFromContext(ctx)` and `WithSession(ctx, session)` are also exported here: the guard writes the session and other modules' handlers read it, while the context key stays private to identity. The composition root adapts another module's audit event type; identity never imports its domain.

A goods receipt writes one event with entity `goods_receipt` and action `create` (`docs/modules/purchase.md`, 2027-01-01). The history panel has no Indonesian labels for its fields yet.

## Permissions

`id.user.read|write`, `id.group.read|write`, `id.audit.read`.

## Screens

The screens live in `apps/web/src/features/identity/` and follow ADR-0010: a list with search, a filter, CSV export of the loaded rows, and print; a form for create/edit; a detail view; and the record history. All visible text is Indonesian; the API's English `message` is never rendered (codes are mapped in `shared/errorMessages.ts`).

| Screen | Route | Permission | Notes |
|---|---|---|---|
| Pengguna (list) | `/identity/users` | `id.user.read` | Server search (debounced), client-side active/inactive filter, CSV export of the loaded rows, print. Group names come from `ListAccessGroups`, which needs `id.group.read`; without it the column shows a count instead of UUIDs. |
| Pengguna baru | `/identity/users/new` | `id.user.write` | Username (rule shown under the field), display name, password typed twice (min 8), groups. `USERNAME_TAKEN` is shown next to the username field. |
| Detail pengguna | `/identity/users/:userId` | `id.user.read` | Read-only data, status, groups, and the history panel. "Ubah" and "Atur ulang kata sandi" need `id.user.write`. |
| Ubah pengguna | `/identity/users/:userId/edit` | `id.user.write` | Display name, active switch, groups. No password field and no delete anywhere: a user is deactivated. `LAST_ADMINISTRATOR` is shown as a banner. |
| Grup akses (list, new, detail, edit) | `/identity/access-groups…` | `id.group.read` / `id.group.write` | Permission checklist in one box with its note on top: one section per module that opens and closes ("Tutup semua" and "Buka semua"; all open at first; each header counts the granted permissions and shows "Hak tinggi" when a granted one is Administrator-level, even when closed), grouped by resource and action inside. An Administrator-equivalent permission carries the "Hak tinggi" badge and one short sentence beside its name (what the holder can do), not a paragraph (decided by the developer on 2026-12-02). The built-in Administrator group is read-only. |
| (sidebar footer) Versi | none: on every screen of the shell | none | Web version, with a reload request when the server's differs; the server's comes from the public `GET /api/v1/health` (`GetHealth`, a platform operation). Moved from the "Tentang" menu entry on 2026-12-30. |
| (dialog) Ubah kata sandi | none: opened from the account menu | `id.session.write` | Own password (current, new twice). A wrong current password (`INVALID_CREDENTIALS`) is shown under the field, not as an expired session. It is a dialog over the current page, not a route (changed on 2026-12-03). |

**Forms (design review, 2026-12-02).** The user form has an "Akun" card beside a "Grup akses" card; the access group form has a "Grup" card (name, active switch) above the "Izin" checklist and no toolbar for the read-only built-in group; changing your own password is a dialog (2026-12-03). All follow the shared form pattern of `docs/design-system.md`. In the access group list, the built-in group has a "Lihat" button and the others "Ubah". Resetting a password uses a danger button, because it ends every session of that account.

**Created and saved (design review, 2026-12-02).** After a successful create or edit the user returns to the list, which shows a one-time success message (decided by the developer). Who created and last changed a record is in its history, not under the title (2026-12-03).

**UI polish (2026-12-03).** A session that ends sends the user to the login page with "Sesi Anda sudah berakhir. Silakan masuk kembali." and returns them to the page they were on. "Hak tinggi" is a `warning` badge (amber), not pink. The password fields say "Minimal 8 karakter". The password reset dialog does not close on Escape or the backdrop while saving, and its success notice is a closable success alert. An empty list tells "no records yet" from "nothing matched" and offers the matching next step; a detail or edit screen that cannot load keeps its header and offers "Coba lagi". The detail pages of users and access groups show the history panel; the page header has no created/changed line. Behaviour of the API and the permissions did not change.

**History panel.** `shared/history/HistoryPanel` shows the audit trail of one record from `ListAuditEvents` filtered by `(entity, entityId)`, newest first. The detail screens show the whole trail with "Muat lebih banyak"; an edit screen shows only the latest 5 under "Riwayat terakhir", without it (the full trail of every activity is left to the activity log of a later phase). Each entry shows when (Asia/Jakarta), who, the action in Indonesian (`create`, `update`, `deactivate`, `login`, `logout`), and every change as a readable `from → to`. The API returns only `actorUserId`, so the panel resolves a display name through `GetUser` (cached) and falls back to a short id when the viewer lacks `id.user.read` or the user is gone. Changes are references only: permission codes and group ids are shown as they are, ids resolved to names when the page already loaded the groups, and raw JSON is never rendered. Without `id.audit.read` the panel is hidden.

**Reset password.** "Atur ulang kata sandi" on the detail page opens a dialog. Resetting ends every session of that account; resetting your own password warns that the current session ends. After a reset the page says all sessions of the user were ended.

**No self-service forgot password.** The sign-in page points the user at the Administrator ("Lupa kata sandi? Hubungi Administrator apotek Anda."); a user who cannot sign in asks for a reset.

## Error codes

| Code | Status | Meaning |
|---|---|---|
| `INVALID_CREDENTIALS` | 401 | Wrong username **or** wrong password; the same code for both, so the response cannot probe which usernames exist. |
| `SESSION_EXPIRED` | 401 | The cookie is missing, unknown, revoked, or past `expires_at`. |
| `PERMISSION_DENIED` | 403 | Signed in, but the user's groups lack the operation's `x-permission`. |
| `USER_INACTIVE` | 403 | A deactivated user tried to sign in. |
| `USER_NOT_FOUND` | 404 | No such user. |
| `ACCESS_GROUP_NOT_FOUND` | 404 | No such access group. |
| `USERNAME_TAKEN` | 409 | The username already exists (unique across the installation). |
| `ACCESS_GROUP_NAME_TAKEN` | 409 | The access group name already exists. |
| `BUILTIN_GROUP_IMMUTABLE` | 409 | An attempt to weaken the builtin Administrator group. |
| `LAST_ADMINISTRATOR` | 409 | An update would leave no active Administrator. |
| `UNKNOWN_PERMISSION` | 422 | A granted permission is not in the registry. |
| `VALIDATION_FAILED` | 422 | A field rule failed; `details` names the field. |

## Deferred

Per-company role assignment (a user's allowed companies), external identity providers, two-factor authentication.

## Known limitations (decided, not yet built)

Recorded after the Phase 1.2 review so they are decisions, not surprises:

- **No password history or complexity policy.** Passwords are checked only for the 8-character minimum: no reuse history, dictionary check, or forced rotation. There is also no self-service "forgot password"; a user who cannot sign in asks an Administrator to reset the password.
- **No login rate limit or lockout.** Brute force is limited only by argon2id cost. Add throttling (per username and per address) in the hardening phase, or earlier if the installation is exposed to the internet.
- **Cookie `Secure` is always on.** Chrome accepts it on `http://localhost`, Safari does not; develop in Chrome (the local Caddy serves plain `http://localhost`). A config switch is added only if it becomes a real problem.
- **Read endpoints are not filtered by `company_id` yet.** `ListUsers`, `GetUser`, and `ListAuditEvents` return the whole installation, which is correct while there is one company. Add the `company_id` filter when the multi-company UI is built (hard rule 13).
- **The use-case layer reads the OpenAPI spec through `platform/http/gen`** to build the permission registry. Allowed by the lint rules (`platform` is shared), but if it becomes awkward, move spec reading into `platform` and pass the registry in.
- **Session expiry uses two clocks.** `expires_at` is computed from the injected clock, but the live-session filter uses the database's `now()`. Tests that fake the clock cannot expire a session; set `expires_at` directly in SQL for those tests.
- **`id.user.write` and `id.group.write` are Administrator-equivalent.** A holder of `id.user.write` can add any user (itself included) to the built-in Administrator group through `UpdateUser`, and can reset any account's password (including an Administrator's) through `ResetUserPassword` and then sign in as it; `LAST_ADMINISTRATOR` does not prevent this. A holder of `id.group.write` can edit the permissions of any non-built-in group it belongs to and grant itself everything. The backend allows both by design (the Administrator decides who receives them). The web access-group form shows a warning from `features/identity/accessGroups/permissionWarnings.ts` when either is ticked, but it does not enforce. A future change could split them (for example separating "assign the Administrator group" from ordinary user edits); recorded as a possible later decision, not built.
