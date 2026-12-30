# 0011. Settings: one table of names and values, defined in the code

- **Status:** Accepted
- **Date:** 2026-12-30

## Context

The pharmacy needs settings that will grow: general settings first, then the receipt, the drug label, and the sales invoice. A branch (a child company) may later want different values, and other clients (Android, iOS) are expected besides the web app.

## Decision

We use **one table, `ms_settings`, with one row per saved value**: company, group, name, value (text), value type (`integer`, `decimal`, `boolean`, `text`), and platform (`all`, `web`, `android`, `ios`). The `masterdata` module owns it; other modules read and write settings through its `module.go`.

**Every setting is defined in the code** with its group, name, type, default, and limits. A name without a definition is refused. The type is also stored with each row, so the table says how to read a value; the code always writes it from the definition, never from a client. A missing row means "not set". A value is resolved as: the company's row for the platform, then the company's `all` row, then (when branches exist) the parent company's, then the default.

Each group has `GET` and `PUT` endpoints (the company comes from the session, never from the client), permissions, changes in the audit log, and one page in the "Pengaturan" menu group.

## Consequences

- A new setting needs a definition, an API field, and a field on the page, but no migration.
- The database checks only the shape of names, platforms, and type names; types and ranges are checked by the code, which every write must go through.
- Reading a value means resolving platform, company, and default in one function of `masterdata`.

## Alternatives considered

- **One typed table per group:** the database would check types and ranges, but every new setting would need a migration.
- **No value type column:** nothing to keep in step with the code, but the table alone would not say how to read a value.
- **One table with a `jsonb` column per group:** harder to read one value and to record who changed it.

## Change log

- 2026-12-30: first version; the developer chose names and values over typed columns, with a platform for future clients and the value type on each row.
