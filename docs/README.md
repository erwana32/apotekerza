# Documentation

Docs, rules, and ADRs are written in **English**. User-facing text (UI, receipts, drug labels, purchase orders, reports) is **Indonesian**, and Indonesian pharmacy terms are kept in their original form where English has no clean equivalent. `glossary.md` maps each term to its English identifier.

## Map

| Path | Contents |
|---|---|
| `architecture.md` | System overview, module list, dependencies, build order, deferred items |
| `modules/<module>.md` | One file per module: responsibilities, status, domain rules, permissions, error codes, deferred items |
| `adr/NNNN-<title>.md` | One architecture decision per file (`0000-template.md` is the template) |
| `conventions/naming.md` | Naming standard for files, tables, API, routes, permissions |
| `conventions/versioning.md` | One app-wide version by git tag, how to choose the number, the changelog, release and rollback rules |
| `glossary.md` | Indonesian pharmacy term ↔ English identifier in code |
| `branding.md` | Company logo source (`source/`), usage rules, brand colours, interface tokens |
| `design-system.md` | App shell, screen patterns, shared components, language and formats, accessibility, printing |
| `prd/` (see `prd/README.md`) | One product requirements document per phase, written by the developer before the phase starts. Overrides provisional assumptions in the module docs |
| `runbooks/` (see `runbooks/README.md`) | Operational procedures (backup, restore, release) |

## Keeping documents current

Documents are updated in the same change as the code, never later. Three layers keep this automatic:

1. **The rule, for every developer and every agent.** Apply the table below before calling a step done.
2. **The report.** After each step the agent lists the documents it updated, or says "no document needed" with the reason (`AGENTS.md`, teaching mode).
3. **The checks.** `make check-docs` (part of `make check`) fails when a module status is invalid or stale, when a table, permission, operation, or error code of the code is missing from its module document, when a link or a `docs/` path is dead, when an ADR header is incomplete, or when a placeholder such as `PR #<number>` is left in a document. `make check-docs-diff` (run before a PR) also fails when the code of a module, a migration, `api/openapi.yaml`, the `Makefile`, or `deploy/` changed without its document. The `reviewer` agent repeats this check (skill `review-change`).

| When you change | Update, in the same change |
|---|---|
| An endpoint (`api/openapi.yaml`) | `docs/modules/<module>.md`: the operation id, its permission, and every error code it can return; then `make gen` |
| A table, column, constraint, or function (migration) | `docs/modules/<module>.md`: the table name in backticks and the rule the constraint enforces; `docs/glossary.md` for a new term |
| A permission | The Permissions section of the module document, and the migration that grants it to `Administrator` |
| An error code | The error table of the module document and `apps/web/src/shared/errorMessages.ts` (its test fails without it) |
| A screen or route | The Screens section of the module document |
| A business rule or a decision you were given | The module document, as a dated line ("Decided by the developer on YYYY-MM-DD"); an ADR when it is an architecture decision (skill `write-adr`) |
| An Indonesian term or an identifier | `docs/glossary.md` |
| A prompt or phase is finished | The steps in "Closing a phase" below: `source/learn.md`, the module documents, the Progress table in `source/start-setup.md` (`done (PR #n)`, the real number, never a placeholder), and the module status line |
| A command, make target, environment variable, or deployment file | `source/learn.md`, the `Makefile` help text, and `deploy/AGENTS.md` |
| Colours, logo, or interface tokens | `docs/branding.md` and `apps/web/src/index.css` |
| The app shell, a screen pattern, a shared UI component, or a UI rule | `docs/design-system.md` (and `apps/web/AGENTS.md` when the folder or code rule changes) |
| A naming rule | `docs/conventions/naming.md` and `scripts/check-naming.sh` |
| A release, a version number, or a tag rule | `docs/conventions/versioning.md`; from Prompt 1.9 on also `CHANGELOG.md` and the release runbook |
| A new document or folder | The map above |

### Closing a phase

A phase (or a numbered prompt such as 1.4) is not done until its documents are brought up to date, in the last change of that phase, before the pull request is opened. The agent does this as the final step and lists every document it touched:

1. `source/learn.md`: what a person can now do or see. Add or refresh the steps for the new capability (tables in the database, new commands, API calls, screens, troubleshooting rows), update the migration list and the "Where to go next" pointer, and re-run every command you changed. A command you could not run is marked as not yet run.
2. The module documents the phase touched (`docs/modules/<module>.md`): status line, Screens, Endpoints, Permissions, Error codes, Deferred.
3. `docs/glossary.md` for new terms, `docs/branding.md` for interface changes, and an ADR change log line for a changed decision.
4. `source/start-setup.md`: the Progress row (`done (PR #n)` with the real number) and the Phase heading.
5. `AGENTS.md` or a nested `AGENTS.md` only when a rule changed.
6. From Prompt 1.9 on: `CHANGELOG.md`, one line per change under `## [Unreleased]` (`docs/conventions/versioning.md`, section 4). Tags and release numbers are the developer's, never the agent's.

`make check-docs-diff` fails when the Progress table marks a prompt as done but `source/learn.md` or `CHANGELOG.md` did not change in the same diff.

A script can detect a missing document but cannot write it. If a check fails, fix the document, never the check.

## Rules

1. **Docs and code change together.** A behaviour change must update `modules/<module>.md` in the same change. A change without the doc update does not pass review.
2. **PRD before each phase.** The developer writes `docs/prd/phase-<N>-<name>.md` before a phase starts. Where a PRD and a module doc disagree, the PRD wins for what it covers; the AI then updates the module doc to match in the same change and reports the difference. A PRD never overrides a hard rule in `AGENTS.md` (change the rule first, with an ADR).
3. **One topic, one canonical document.** Never keep two competing versions. If a document and the code disagree, report it; do not silently pick one.
4. **ADRs** are required for architecture decisions (module boundaries, technology, core data model, cross-module policy). Use the format in `adr/0000-template.md`. An ADR always describes the current decision. When a decision changes, edit the ADR and add a dated line to its Change log (what changed and why); do not create a new ADR just to replace an old one. Numbers are sequential and never reused.
5. **Module status** starts with `Planned` (no code and no migrations yet), `In progress` (code exists, the exit criteria of the module's phase are not met), or `Stable` (the exit criteria are met and merged). Detail may follow in parentheses. Update it in the change that moves the module from one state to the next. `make check-docs` rejects any other value and rejects `Planned` for a module that already has code.
6. **Regulatory assumptions** (narcotics, psychotropics, prescriptions, tax, retention) are written as assumptions and tagged `Needs APJ confirmation`. Do not state them as fact until confirmed.
7. **No personal data.** Examples of patients, doctors, and staff use invented data.
8. A document opens with one sentence of purpose, then content. Avoid generic prose that is not specific to this project.
9. Cross-references use paths relative to the repo root (e.g. `docs/modules/inventory.md`).
10. Keep Indonesian terms in their original form and italicise on first use in a document (*resep*, *racikan*), with the English identifier in parentheses.
