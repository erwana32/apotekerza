# Module: finance

Chart of accounts, double-entry journals, general ledger, accounts payable, cash/bank, and financial reports.

- **Status:** In progress (Prompt 2.1: `PostJournal` and `ReverseJournal` work; no endpoints or reports)
- **Depends on:** `masterdata`
- **Table prefix:** `account_` (one schema, ADR-0001; permissions start with `account.`, `docs/conventions/naming.md`, section 2)

## Responsibilities

- Chart of accounts seeded with a standard Indonesian set, editable.
- Journals: balanced (debit = credit), append-only. Corrections use `reversing_journal`.
- Automatic journals from other modules through the `finance` interface, inside the caller's transaction (sale, goods receipt, supplier payment, stock adjustment).
- General ledger, trial balance, income statement, balance sheet, financial statements.
- Accounts payable per supplier (PBF): invoices, payments, ageing.
- Cash and bank accounts; cashier session cash reconciliation differences.

## Data model

### `account_accounts` (chart of accounts, *bagan akun*)

One chart per company. Decided by the developer on 2026-12-31.

| Column | Rule |
|---|---|
| `id`, `company_id` | UUIDv7; the company whose books these are |
| `code` | `N-NNNN`, unique per company |
| `name` | Indonesian, trimmed, 1 to 100 characters, editable |
| `account_type` | `asset`, `liability`, `equity`, `revenue`, `expense` |
| `system_key` | Optional, unique per company. How code finds the account it posts to, whatever its code and name |
| `is_active` | Accounts are deactivated, never deleted. An account with a `system_key` cannot be deactivated |
| `created_at`, `created_by`, `updated_at`, `updated_by` | Audit columns (ADR-0010) |

Seeded for every company that exists when the migration runs (`NULL` actors):

| Code | Name | `system_key` |
|---|---|---|
| 1-1100 | Kas | `cash` |
| 1-1300 | Persediaan Barang Dagang | `inventory` |
| 2-1100 | Hutang Dagang | `accounts_payable` |
| 2-1200 | PPN Keluaran | `vat_output` |
| 4-1000 | Penjualan | `sales_revenue` |
| 5-1000 | Harga Pokok Penjualan | `cost_of_goods_sold` |

No company-creation operation exists yet. When one does, it must create these accounts in the same transaction. There is no input VAT (*PPN Masukan*) account; whether goods receipts need one `Needs APJ confirmation` (and an accountant).

### `account_journal_entries` and `account_journal_lines` (journals, *jurnal*)

Append-only. Decided by the developer on 2026-12-31.

| Header column | Rule |
|---|---|
| `id`, `company_id` | UUIDv7; the company |
| `document_number` | `JU/YYYY/MM/NNNNN`, unique per company, numbered per month without gaps |
| `entry_date` | Accounting date in Asia/Jakarta; sets the month of the number |
| `status` | Always `posted`: a journal is never edited or marked `cancelled`, it is reversed |
| `currency` | Always `IDR` |
| `description` | Trimmed, 1 to 200 characters |
| `source_type`, `source_id` | The document that caused it; both set or both empty. Not unique: one document may post several journals |
| `reverses_entry_id` | The journal this one reverses, of the same company. Unique: a journal is reversed at most once |
| `posted_at` | Set by the database to the time of the posting transaction |
| `posted_by` | The user who posted; empty means the system |

| Line column | Rule |
|---|---|
| `id`, `company_id`, `journal_entry_id` | The company must be that of the header |
| `line_no` | Above zero, unique per journal |
| `account_id` | An account of the same company |
| `debit_amount`, `credit_amount` | `numeric(18,2)`, never negative, exactly one above zero |
| `description` | Optional; if given, trimmed, 1 to 200 characters |

### `account_journal_sequences`

One row per `company_id` and `period` (first day of a month) with `last_number`. The number is taken inside the posting transaction, so a rollback leaves no gap; postings of one company and month wait for each other.

### Database triggers

- `UPDATE`, `DELETE`, and `TRUNCATE` on headers and lines are rejected.
- At commit, a journal with no lines or with debit ≠ credit is rejected (`account_journal_entries_balanced`).
- A line can only be added in the transaction that posted its journal (`account_journal_lines_same_transaction`).

Before go-live only, trial journals can be erased with `docs/runbooks/reset-trial-data.md` (ADR-0004).

The triggers stop mistakes, not deliberate tampering: the backend connects as the database owner, which can disable them (see Deferred).

## Rules and invariants

- Every journal balances. A journal is posted atomically with the document that caused it.
- The database also enforces the balance (decided by the developer on 2026-12-31, ADR-0004; see "Database triggers").
- Currency is IDR only in version 1; a `currency` column exists.
- Money is `numeric(18,2)`. **Rounding** happens only at documented points: per line total, the value of an issued stock movement (`docs/modules/inventory.md`, "Cost and journals"), and at the sale `rounding_amount` (cash rounding). Document the exact rule of the others here when implemented.
- Reports read only the ledger; there are no summary tables.
- VAT is posted according to the product's tax setting. Which items are taxable `Needs APJ confirmation` (and an accountant).

## Public interface

Built:

- `PostJournal(ctx, tx, entry, postedBy)` returns the journal's id and number. It validates the journal, finds each account by `system_key` for the company, takes the next number of the month, and inserts header and lines, all in the caller's transaction. `postedBy` is nil for a system action. No audit entry is written: the journal itself says who posted it and when. Callers post as late in their transaction as they can, because other postings of the same company and month wait until it ends.

- `ReverseJournal(ctx, tx, companyID, entryID, entryDate, description, postedBy)` posts a new journal that swaps debit and credit on the same accounts, keeps the source document, and sets `reverses_entry_id`. The original is not touched. The caller passes the date (normally the day of the void, never before the original's date) and the Indonesian description. A journal is reversed at most once, and a reversal cannot be reversed: to redo, post a new journal. No audit entry is written; the calling module records the void.

Goods receipts (`docs/modules/purchase.md`) are the first documents whose payable journals are posted this way, through `inventory.Receive` (2027-01-01). `pos` posts the money side of a cash sale, Dr Kas / Cr Penjualan (source type `sale`, 2027-01-02). `inventory.ReverseReceipt` is the first caller of `ReverseJournal`: cancelling a receipt debits accounts payable (or cash) and credits inventory.

After an error from either function the caller rolls its transaction back.

Not built yet: `GetAccountBalance`, `RegisterPayable`, `RecordPayment`.

## Permissions

`account.journal.read|post`, `account.account.read|write`, `account.payable.read|write`, `account.report.read`.

## Error codes

| Code | Status | Meaning |
|---|---|---|
| `JOURNAL_UNBALANCED` | 422 | Fewer than two lines, or total debit ≠ total credit. |
| `ACCOUNT_NOT_FOUND` | 404 | A line names an account that does not exist. |
| `JOURNAL_NOT_FOUND` | 404 | The company has no such journal. |
| `JOURNAL_ALREADY_REVERSED` | 409 | The journal was reversed before. |
| `JOURNAL_NOT_REVERSIBLE` | 422 | The journal is itself a reversal. |
| `PERIOD_CLOSED` | 409 | Reserved; period closing is deferred. |

Other invalid journal input is `VALIDATION_FAILED` (422). A journal is checked before anything is written: it needs a company, an entry date, a description of 1 to 200 trimmed characters, at most one source (type and id together), and on each line a known account, an optional description of 1 to 200 trimmed characters, and exactly one amount above zero with at most two decimals. Amounts are rejected, never rounded.

## Deferred

Customer receivables and credit limits, multi-currency, e-Faktur, period closing, consolidation across companies.

Before production: a separate non-superuser database role for the backend, so it cannot disable the ledger triggers (a deployment change for every table, its own slice).
