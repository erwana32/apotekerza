---
name: review-change
description: Review checklist for a change in apotekerza. Used by the read-only reviewer agent; use it to review a diff against the project's hard rules.
---

# review-change

Read-only. Use `git diff`, `git log`, `git show`. Do not edit files.

## Steps

1. Read the root `AGENTS.md`, the nested `AGENTS.md` of every folder in the diff, and `docs/modules/<module>.md` of every module touched.
2. Walk the checklist below. For each finding give `path/file:line`, the rule it breaks, and the consequence.
3. Report most severe first, and separate: hard-rule violations, confident bugs, suggestions. Do not report what you cannot point to in the code.

## Checklist

**Boundaries**
- Does any module import another module's `domain/`, `app/`, `httpapi/`, or `store/`? Does any code skip an owner's checks by writing its tables directly (journals without `finance.PostJournal`, stock without FEFO)? Reading other modules' tables is allowed (ADR-0001).
- Is there a dependency cycle against the table in `docs/architecture.md`?

**Ledger and stock**
- Any `UPDATE`/`DELETE` on journal or stock movement rows? Corrections must be reversing entries.
- Is a journal posted in the same transaction as its document and stock movements?
- FEFO respected? Expired batches blocked? Batch and expiry mandatory on receipt when tracked?
- Cost per batch, no averaging?

**Documents (ADR-0010)**
- Statuses only from `draft`, `confirmed`, `posted`, `cancelled`? Does a draft ever create journal lines or stock movements? Can a confirmed or posted document be edited or deleted (it must be cancelled by a reversing document)?
- Is the document number assigned by the server when the document leaves `draft`? Does the document page show its history?

**Documents (docs/README.md, "Keeping documents current")**
- Walk the table: for each kind of change in the diff, was the document in the same change (module doc, glossary, error table, Progress table, `source/learn.md`, branding)? Run the equivalent of `make check-docs-diff` by reading `git diff --name-only` against the base.
- If the change closes a phase or numbered prompt: is "Closing a phase" (`docs/README.md`) done, that is `source/learn.md` refreshed (new steps, migration list, "Where to go next"), module documents, Progress row?
- Does a module status line still tell the truth (`Planned` only without code)? Is a placeholder such as `PR #<number>` left in a document? Does a document and the code disagree (report, do not choose)?

**UI (docs/design-system.md)**
- Does the screen reuse the shared blocks (`shared/ui`, `shared/list`, `shared/history`, `PageHeader`) instead of a second implementation? Does it follow the list, form, and document patterns, with empty, loading, and error states in Indonesian?
- Colours only from tokens (`make check-design` passes)? Blue = action, pink = hover, green = selected; state not by colour alone; focus ring kept; keyboard reachable?
- Write actions hidden without the permission; a record without write permission shown as values (view mode or a data card), not a greyed-out form; deferred features **not drawn** (module document only); deactivation is a status, not a delete?
- Header: back arrow, no subtitle, no created/changed line; form buttons through `FormToolbar` (title row, bottom bar on a phone); the list has the pager, a frozen header, and the "No." column?
- Every mutation wrapped in `unwrap(await api.X(...))`? Every number field a `DecimalInput` form (no `5.0000` shown)? A new audited field labelled in `historyFormat.ts`? A new format rule in the `zod` schema, the Go domain, and `openapi.yaml` alike?
- `pnpm exec tsc -b` run (`make check` does not)? Screen looked at at desktop, about 960 px, and phone width?
- Numbers, money, and dates through `shared/format`; error text through `shared/errorMessages`; the home screen is named Dashboard?

**Release (docs/conventions/versioning.md)**
- Does the change have its line under `## [Unreleased]` in `CHANGELOG.md`, with breaking changes and migrations named?
- Was no tag created and no `package.json` version touched?

**Money and numbers**
- Any `float` for money or quantity? Decimal strings in the API?
- Rounding only at documented points?

**API and generated code**
- Spec changed first? `operationId` unique and `VerbNoun`? `x-permission` set?
- Any hand edit of generated code or an existing migration?
- Database naming (`docs/conventions/naming.md`, section 2): table `<code>_<plural>` (module code), explicit constraint/index/trigger names starting with the table (`_key`, `_idx`), booleans `is_`/`has_`, status as `text` + `CHECK` (no `ENUM`), no new schema, no `search_path`. Does a Go constant that matches a constraint name still match the migration?
- Handler thin; logic in the service?

**Security and data**
- Permission checked on the backend for every endpoint?
- Patient data or personal data in logs, tests, examples, or docs?
- Secrets or `.env` values committed?

**Tests and docs**
- Tests for finance/stock logic? Integration tests on a real PostgreSQL, no mocked database?
- `docs/modules/<module>.md` updated in the same change? ADR for an architecture decision?
- Regulatory claims written as assumptions with `Needs APJ confirmation`?

**Naming and language**
- File prefixes and test suffixes per `docs/conventions/naming.md` (`make check-naming` passes)?
- English in code, docs, and commits; Indonesian only for user-facing text; term names per `docs/glossary.md`?
