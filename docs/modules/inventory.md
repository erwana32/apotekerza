# Module: inventory

Batches, expiry, stock movements, FEFO allocation, batch cost, stock take, and stock reports.

- **Status:** In progress (Prompt 2.2: `Receive` and `ReserveAndIssue` work; `ReverseReceipt` added for cancelling a goods receipt; no endpoints or reports yet)
- **Depends on:** `masterdata`, `finance`
- **Table prefix:** `stock_` (one schema, ADR-0001; permissions start with `stock.`, `docs/conventions/naming.md`, section 2)

## Responsibilities

- Stock book: append-only `stock_movements` per product and batch (`quantity` signed, in the smallest unit, `warehouse_id`, `batch_unit_cost`, reason, source document reference).
- Batches: batch number + `expiry_date` per received lot. For products with `tracks_batch = false`, each receipt creates its own implicit batch with no number or expiry date (ADR-0005).
- **FEFO allocation:** leaving stock takes the earliest `expiry_date` first. Automatic by default; manual batch choice needs `pos.sale.override_batch` and records a reason. Expired batches cannot be sold or received. How near-expiry stock is treated at receipt and at sale (refused, or a warning) follows the company's "Peringatan Kadaluarsa" settings (`docs/modules/masterdata.md`; decided by the developer on 2026-12-30). **Not enforced yet:** they are applied with the expiry report (Prompt 3.2), so switching them on has no effect on stock until then (decided by the developer on 2026-12-31).
- **Costing:** cost per batch; see "Cost and journals". Extra purchase costs are allocated to batches at receipt. Price corrections after receipt need a correction document.
- Stock take: physical count creates adjustment movements and a journal through `finance`.
- Opening stock: a "opening balance" goods receipt that creates its own journal (no shortcut around the ledger).

## Data model

Both tables are append-only: triggers reject `UPDATE`, `DELETE`, and `TRUNCATE`. Decided by the developer on 2026-12-31.

### `stock_batches`

One row per receipt line, so the same batch number received twice is two rows with their own cost.

| Column | Rule |
|---|---|
| `id`, `company_id`, `product_id` | UUIDv7; the company and the product |
| `batch_number` | Trimmed, 1 to 50 characters; empty for an implicit batch |
| `expiry_date` | Set together with `batch_number`, or both empty |
| `batch_unit_cost` | `numeric(18,6)`, never negative |
| `created_at`, `created_by` | When and who; an empty actor means the system |

### `stock_movements`

The stock book.

| Column | Rule |
|---|---|
| `id`, `company_id` | UUIDv7; the company |
| `warehouse_id` | A warehouse of the same company |
| `product_id`, `batch_id` | The batch must be of the same company and product |
| `quantity` | `numeric(18,4)`, signed, in the smallest unit, never zero |
| `batch_unit_cost` | `numeric(18,6)`, copied from the batch |
| `value_amount` | `numeric(18,2)`, zero or with the sign of `quantity` |
| `reason` | `receipt` (positive), `issue` (negative), or `receipt_reversal` (negative) |
| `reverses_movement_id` | Set on a reversal only: the movement it takes back, with the same batch and warehouse. Unique, so a movement is reversed at most once |
| `movement_date` | Date in Asia/Jakarta, the same as the journal's date |
| `source_type`, `source_id` | The document that caused it; required |
| `created_at`, `created_by` | When and who; an empty actor means the system |

At commit, the database rejects a movement that leaves a batch with a quantity or value below zero in a warehouse (`stock_movements_not_negative`). This catches code that writes the table directly. It does not see other open transactions, so the row locks of `ReserveAndIssue` are what stop two sales from overselling.

## Reports (computed from the stock book)

Stock/Inventory report (stock card per product and per batch), **Product List** (stock joined with master data on screen), **Expiry report**. The **Defecta** is owned by `purchase` (it ends in a purchase plan); `inventory` owns the stock tables that the Defecta joins.

### Stock figures used by the Defecta

Per product: stock on hand (sum of batches that are not expired, in the smallest unit) and the nearest expiry. `purchase` may join the inventory tables directly (ADR-0001); a shared query or view `v_inventory_product_stock` is optional. The exact definition of "available stock" (whether near-expiry batches count) is an assumption: see `docs/modules/purchase.md`, Defecta.

## Rules and invariants

- Stock never goes negative by default; selling more than available is rejected with `INSUFFICIENT_STOCK` (a setting for backorder is deferred).
- Every movement is posted together with its journal in the same transaction (see "Cost and journals").
- A batch is sellable on its expiry date and expired from the next day in Asia/Jakarta (decided by the developer on 2026-12-31, `Needs APJ confirmation`).
- A batch's remaining quantity and value are the sums of its movements; there is no balance table. An issue locks the batches it reads, so two sales cannot take the same stock.
- Corrections are reversing movements. No `UPDATE`/`DELETE` of movements.
- **Every movement has a warehouse** (decided by the developer on 2026-12-30, ADR-0004): `warehouse_id` is `NOT NULL` and points to `ms_warehouses`. Until a screen lets the user choose, it is the default warehouse of the document's company. A reversing movement uses the warehouse of the movement it reverses. **FEFO and the availability check work per warehouse** (decided by the developer on 2026-12-30): a sale can only take stock that is in the warehouse it sells from.
- **Every stock query and movement filters on `company_id`**, although version 1 has one company, so that a branch can be added without revisiting each query (decided by the developer on 2026-12-30).
- **Column contract with `masterdata`:** `stock_movements.product_id` is read by `ms_product_has_stock_movements(p_product_id)` (created by the masterdata migration) to lock a product's smallest unit once it has any movement. Keep the column name; integration tests call the function against the real table.

## FEFO order

Decided by the developer on 2026-12-31.

1. Expired batches and empty batches are skipped. Stock that is only expired is `INSUFFICIENT_STOCK`.
2. The earliest `expiry_date` goes first; on a tie, the earlier receipt.
3. Batches without an expiry date go after all dated ones, oldest receipt first. A product has both kinds only after its batch tracking was switched.

## Cost and journals

Decided by the developer on 2026-12-31 (ADR-0005).

- `Receive` takes the **total value** of each line. The batch's unit cost is that value divided by the quantity, with 6 decimals.
- An issued movement is worth quantity × unit cost rounded to 2 decimals (half up), never more than the batch's remaining value. The issue that empties a batch takes all the remaining value.
- **`inventory` posts the journal, one per call**, through `finance.PostJournal`, with the source document of the call. The caller does not post it again.

| Call | Debit | Credit |
|---|---|---|
| `Receive` | Persediaan (`inventory`) | The account the caller names (accounts payable for a goods receipt) |
| `ReserveAndIssue` | Harga Pokok Penjualan (`cost_of_goods_sold`) | Persediaan (`inventory`) |

- A call worth 0,00 in total (for example only bonus goods) moves stock and posts no journal, because a journal line needs an amount above zero.

Worked example on 2026-12-31, in tablets: batch C has 50 at 400 (expired 2026-11-30), batch A 100 at 500 (expires 2027-03-31), batch B 200 at 550 (expires 2027-09-30). Selling 130 skips C and takes 100 from A and 30 from B: debit Harga Pokok Penjualan 66.500, credit Persediaan 66.500. Selling 310 is `INSUFFICIENT_STOCK`, because only 300 are sellable.

## Public interface

`ReserveAndIssue` (FEFO; all lines of a document in one call), `Receive`, `ReverseReceipt`, and `Available`. Not built yet: `Adjust`, `GetStock`, `GetBatchesForProduct`.

## `Receive`

Takes the caller's transaction: company, date (Asia/Jakarta), source document, journal description, the account to credit, and lines of product, quantity (smallest unit), total value, batch number, and expiry date. It writes one batch and one movement per line into the company's default warehouse, then one journal, and returns the batch ids and the journal (none when the receipt is worth 0,00). The source, date, and every line are checked before anything is written. The journal (its description and accounts) is checked by `finance` when it is posted, so a refusal there needs the caller to roll back; a receipt worth 0,00 posts no journal and so does not check them.

- A batch-tracked product needs a batch number (trimmed, 1 to 50 characters) and an expiry date not before the receipt date; other products must have neither.
- A product that is not sold (`is_sold`) can still be received.
- It holds the product rows (`FOR SHARE`, in id order) until the transaction ends, so the smallest unit cannot change under a first receipt. A caller that converts to the smallest unit must take the same lock before it reads the unit.
- No audit entry is written: each movement records who and when, and the calling document audits its own action (decided by the developer on 2026-12-31).

The first caller is the goods receipt of `purchase` (`docs/modules/purchase.md`, "Posting"), with source type `goods_receipt` (2027-01-01).

## `ReserveAndIssue`

Takes the caller's transaction: company, date (Asia/Jakarta, which also decides what is expired), source document, journal description, and lines of product and quantity. It takes each line from the company's default warehouse in FEFO order, writes the `issue` movements and one journal, and returns the batches each line used. If any line is short, `INSUFFICIENT_STOCK` names the product and nothing is written.

- It locks the batches of all the products in id order until the transaction ends, so a second sale of a product waits and then sees what is left.
- The transaction must be `READ COMMITTED`, PostgreSQL's default; any other level is refused, because the sale that waited would still see the old quantities (decided by the developer on 2026-12-31).
- Call it once with all the lines of a document, **before** any journal is posted in the same transaction: a caller that already holds the month's journal number while waiting for batches can deadlock with another sale.
- The caller passes today's date. `Date` alone decides what is expired, so a past date could take stock that has since expired.

## `ReverseReceipt`

Decided by the developer on 2027-01-01. Takes the caller's transaction: company, date (Asia/Jakarta, not before the receipt), source document, and journal description. For each `receipt` movement of the source it writes a `receipt_reversal` movement with the opposite quantity and value in the same batch and warehouse, then reverses the receipt's journal through `finance.ReverseJournal` (none when the receipt was worth 0,00). Nothing is updated or deleted; the emptied batches stay and FEFO skips them.

- **Refused with `STOCK_ALREADY_USED`** when any of the batches has another movement, even if the quantity has since come back. `details.productId` names one such product. Returning used goods to the supplier is a later phase.
- It locks the batches in id order, as an issue does, so a sale and a cancellation cannot both take the same stock. The transaction must be `READ COMMITTED`.
- Like `Receive`, it writes no audit entry; the calling document does.

## `Available`

Per product, what an issue of the given date could take from the default warehouse, in the smallest unit: the same batches `ReserveAndIssue` would use, without locks. It only informs a screen (the POS preview); the issue itself decides.

## Permissions

`stock.stock.read`, `stock.stock.adjust`, `stock.stocktake.write`, `stock.cost.read` (batch cost, sensitive), `stock.report.read`.

## Error codes

| Code | Status | Meaning |
|---|---|---|
| `INSUFFICIENT_STOCK` | 409 | The sellable batches in the warehouse hold less than asked for. |
| `STOCK_ALREADY_USED` | 409 | A receipt cannot be reversed because stock of its batches has moved. |
| `BATCH_EXPIRED` | 422 | An expired batch was received (later also: picked by hand). |
| `BATCH_REQUIRED` | 422 | A batch-tracked product was received without a batch number. |
| `EXPIRY_REQUIRED` | 422 | A batch-tracked product was received without an expiry date. |
| `PRODUCT_NOT_FOUND` | 404 | A line names a product that does not exist. |
| `WAREHOUSE_NOT_FOUND` | 404 | The company has no default warehouse. |

Other invalid input is `VALIDATION_FAILED` (422), for example a quantity that is zero, negative, or has more than 4 decimals.

## Deferred

Racks as stock locations, multi-warehouse transfers, consignment, FIFO as a per-product costing policy.

Before the stock history grows (Phase 3): `ReserveAndIssue` locks and sums every batch a product ever had, including empty and expired ones, so sales slow down over time.

### A larger pharmacy: central warehouse and branches (possible, not planned)

Recorded on 2026-12-30 so that Phase 2 does not block it. Nothing here is built or approved.

- A **warehouse** is a place that holds the stock of one company (for example a central store beside the selling stock). Moving stock between two warehouses of one company is a stock transfer: two movements, the same batch and cost, no profit or loss.
- A **branch** (cabang) is a child company (`ms_companies.parent_id`) with its own warehouses, sales, and reports. Stock that moves between companies needs its own transfer document and accounting rule.
- Still missing for this: the transfer documents, a choice of receiving and selling warehouse, minimum stock per warehouse, stock take per warehouse, creating a branch (with its default warehouse in the same transaction), limiting a user to a branch, and prices per branch (products and contacts are shared today).
- **Assumptions, `Needs APJ confirmation`:** whether each branch needs its own licence and APJ, whether one central warehouse may supply several pharmacies, and (with a tax adviser) how transfers are taxed when branches are separate legal entities.

