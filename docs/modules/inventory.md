# Module: inventory

Batches, expiry, stock movements, FEFO allocation, batch cost, stock take, and stock reports.

- **Status:** Planned
- **Depends on:** `masterdata`, `finance`
- **Table prefix:** `stock_` (one schema, ADR-0001; permissions start with `stock.`, `docs/conventions/naming.md`, section 2)

## Responsibilities

- Stock book: append-only `stock_movements` per product and batch (`quantity` signed, in the smallest unit, `warehouse_id`, `batch_unit_cost`, reason, source document reference).
- Batches: batch number + `expiry_date` per received lot. Products with `tracks_batch = false` use one implicit batch.
- **FEFO allocation:** leaving stock takes the earliest `expiry_date` first. Automatic by default; manual batch choice needs `pos.sale.override_batch` and records a reason. Expired batches cannot be sold or received. How near-expiry stock is treated at receipt and at sale (refused, or a warning) follows the company's "Peringatan Kadaluarsa" settings (`docs/modules/masterdata.md`; decided by the developer on 2026-12-30).
- **Costing:** cost per batch. COGS = sum(quantity × batch cost). Inventory value = sum(remaining batch quantity × batch cost). Extra purchase costs are allocated to batches at receipt. Price corrections after receipt need a correction document.
- Stock take: physical count creates adjustment movements and a journal through `finance`.
- Opening stock: a "opening balance" goods receipt that creates its own journal (no shortcut around the ledger).

## Reports (computed from the stock book)

Stock/Inventory report (stock card per product and per batch), **Product List** (stock joined with master data on screen), **Expiry report**. The **Defecta** is owned by `purchase` (it ends in a purchase plan); `inventory` owns the stock tables that the Defecta joins.

### Stock figures used by the Defecta

Per product: stock on hand (sum of batches that are not expired, in the smallest unit) and the nearest expiry. `purchase` may join the inventory tables directly (ADR-0001); a shared query or view `v_inventory_product_stock` is optional. The exact definition of "available stock" (whether near-expiry batches count) is an assumption: see `docs/modules/purchase.md`, Defecta.

## Rules and invariants

- Stock never goes negative by default; selling more than available is rejected with `INSUFFICIENT_STOCK` (a setting for backorder is deferred).
- Every movement is posted together with its journal in the same transaction (see `post-journal` and `stock-movement` skills).
- Corrections are reversing movements. No `UPDATE`/`DELETE` of movements.
- **Every movement has a warehouse** (decided by the developer on 2026-12-30, ADR-0004): `warehouse_id` is `NOT NULL` and points to `ms_warehouses`. Until a screen lets the user choose, it is the default warehouse of the document's company. A reversing movement uses the warehouse of the movement it reverses. **FEFO and the availability check work per warehouse** (decided by the developer on 2026-12-30): a sale can only take stock that is in the warehouse it sells from.
- **Every stock query and movement filters on `company_id`**, although version 1 has one company, so that a branch can be added without revisiting each query (decided by the developer on 2026-12-30).
- **Column contract with `masterdata`:** `stock_movements.product_id` is read by `ms_product_has_stock_movements(p_product_id)` (created by the masterdata migration) to lock a product's smallest unit once it has any movement. Keep the column name. **Phase 2 must add an integration test that calls the function against the real table**, replacing the stub-based test in masterdata that exists only because the table does not yet exist.

## Public interface

`ReserveAndIssue` (FEFO), `Receive`, `Adjust`, `GetStock`, `GetBatchesForProduct`.

## Permissions

`stock.stock.read`, `stock.stock.adjust`, `stock.stocktake.write`, `stock.cost.read` (batch cost, sensitive), `stock.report.read`.

## Error codes

`INSUFFICIENT_STOCK`, `BATCH_EXPIRED`, `BATCH_REQUIRED`, `EXPIRY_REQUIRED`.

## Deferred

Racks as stock locations, multi-warehouse transfers, consignment, FIFO as a per-product costing policy.

### A larger pharmacy: central warehouse and branches (possible, not planned)

Recorded on 2026-12-30 so that Phase 2 does not block it. Nothing here is built or approved.

- A **warehouse** is a place that holds the stock of one company (for example a central store beside the selling stock). Moving stock between two warehouses of one company is a stock transfer: two movements, the same batch and cost, no profit or loss.
- A **branch** (cabang) is a child company (`ms_companies.parent_id`) with its own warehouses, sales, and reports. Stock that moves between companies needs its own transfer document and accounting rule.
- Still missing for this: the transfer documents, a choice of receiving and selling warehouse, minimum stock per warehouse, stock take per warehouse, creating a branch (with its default warehouse in the same transaction), limiting a user to a branch, and prices per branch (products and contacts are shared today).
- **Assumptions, `Needs APJ confirmation`:** whether each branch needs its own licence and APJ, whether one central warehouse may supply several pharmacies, and (with a tax adviser) how transfers are taxed when branches are separate legal entities.

