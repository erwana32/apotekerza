# 0004. Double-entry, append-only ledger and stock book

- **Status:** Accepted
- **Date:** 2026-11-24

## Context

Sales, goods receipts, and stock movements must produce journals automatically, and the pharmacy needs an auditable history. Cash-only records would have to be rewritten later.

## Decision

Finance uses double-entry bookkeeping from the start. Journal lines and stock movements are append-only: a correction or void is a reversing journal or reversing stock movement, never an `UPDATE` or `DELETE`. Cross-module posting (sale, stock, journal) happens synchronously in one database transaction. Every stock movement records its warehouse (`warehouse_id`, `NOT NULL`, pointing to `ms_warehouses`): one row has one warehouse and a signed quantity, and until there is a screen to choose one the system uses the company's default warehouse. Sales carry an idempotency key. A balance identity for sales is a property test. The append-only rule is enforced by database triggers on the journal and stock movement tables, so it holds whichever module writes (ADR-0001).

One exception: **before go-live**, the database owner may erase all trial journals with `docs/runbooks/reset-trial-data.md`, which switches the truncate triggers off and on again in one transaction. The application never does this, and `UPDATE` and `DELETE` stay rejected.

## Consequences

- Reports are computed from the ledger and stock book with no summary tables, so they always match the transactions.
- History is complete and auditable.
- Stock per warehouse is known from the first movement, so a second warehouse needs no back-fill. A transfer will be two movements (out of one, into the other).
- Voids create documents instead of removing rows, so reports must handle reversals.
- Other modules may write these tables directly (ADR-0001), so checks in application code (FEFO, `INSUFFICIENT_STOCK`) can be skipped by a direct `INSERT`. The convention (not enforced) is that code posts through `finance.PostJournal` and `inventory.Receive`/`ReserveAndIssue`.
- The journal balance does not rely on that convention: a deferred constraint trigger rejects an unbalanced or empty journal at commit, and lines cannot be added to a journal from an earlier transaction. The cost is one check per inserted line, and the error surfaces at commit. A similar trigger rejects a stock movement that leaves a batch below zero in a warehouse; it cannot see uncommitted rows, so row locks, not the trigger, stop concurrent overselling.

## Alternatives considered

- **No warehouse on movements:** simpler now, but the column could not be filled later for old rows, because they are append-only.
- **Odoo-style source and destination locations:** covers staged warehouse flows, but needs a location hierarchy and virtual locations that one pharmacy does not need.
- **Simple cash in/out:** easier at first, but automatic journals from POS and stock would require rewriting the data later.
- **Asynchronous posting (outbox) for journals:** risks a sale existing without its journal. Outbox stays only for non-critical side effects.

## Change log

- 2026-12-31: the database rejects a negative batch with a deferred constraint trigger (decided by the developer in Prompt 2.2).
- 2026-12-31: trial journals may be erased before go-live by a runbook (decided by the developer).
- 2026-12-31: the database enforces the journal balance with a deferred constraint trigger (decided by the developer in Prompt 2.1; before this it was only a recommended mitigation).
- 2026-12-30: stock movements carry a `warehouse_id` (decided by the developer before the first inventory migration).
- 2026-11-26: added that triggers enforce append-only whichever module writes, and the mitigations for direct writes, after ADR-0001 moved to one schema with free SQL access.
