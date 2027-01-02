# Module: pos

Cashier sessions, sales, payments per channel, voids, and receipts.

- **Status:** In progress (Prompt 2.4: a cash sale can be previewed and posted through the API; listed and read back; the cashier, sales list, and sale detail screens work)
- **Depends on:** `masterdata`, `inventory`, `finance`
- **Table prefix:** `pos_` (one schema, ADR-0001)

## Responsibilities

- **Cashier session:** open and close a shift with a cash reconciliation difference. Its lifecycle is `open` → `closed` (not the document statuses of ADR-0010).
- **Sale:** lines (product, unit, quantity, price, discount), document-level charges (`embalase_fee`, `service_fee`, shipping, additional cost, `rounding_amount`), discount, tax. Stock leaves by FEFO automatically (a setting; manual batch choice needs `pos.sale.override_batch`).
- **Payments** split across configurable channels (cash, transfer, QRIS, debit, ...). The channel list is data, extensible later (credit is deferred).
- **Void:** a reversing document with reversing stock movements and journal. A sale is never deleted.
- **Receipt:** printed from the browser (58/80 mm print CSS). Indonesian text.
- **Idempotency:** each sale carries `client_request_id`; client and server timestamps are stored; the invoice number is assigned by the server at posting.
- Sales referencing a prescription only store a neutral `prescription_ref`; `pos` knows nothing about prescriptions otherwise.

## Minimal sale (Prompt 2.4)

Decided by the developer on 2027-01-01.

- Pricing (`PriceSale`, non-PKP): 1 to 100 lines; line total = quantity × price, 2 decimals half up, and above zero; subtotal = total, PPN 0; change = money received − total. A property test checks that a sale balances.
- A sale is posted when it is saved. No cashier sessions, split or non-cash payment, discounts, fees, rounding, void, or printed receipt yet, so a wrong sale stays in the books.
- The price is the product unit's selling price, taken by the server; a price of 0 is refused. The number is `PJ/YYYY/MM/NNNNN`, per company and month, without gaps. The date is the server's date in Asia/Jakarta.
- **PPN:** a non-PKP pharmacy records no PPN and the whole price is revenue; a PKP takes it from inside the price or adds it (ADR-0012). Prompt 2.4 builds the non-PKP sale only. `Needs APJ confirmation` and an accountant.
- Products of class resep, OOT, psychotropic, narcotic, or precursor, and products with "Memerlukan resep" on, cannot be sold until `pharmacy` exists. `Needs APJ confirmation`.

## Posting

`CreateSale` does all of this in one transaction, so everything is written or nothing:

1. A `clientRequestId` that already posted a sale returns that sale; the new input is ignored.
2. Lock the products (`FOR SHARE`, id order). Refuse a product that is not sold or needs a prescription.
3. Price with the units' selling prices. A total other than `expectedTotalAmount` is `PRICE_CHANGED`; too little money is `PAYMENT_INSUFFICIENT`.
4. Take the month's next number, before any batch or journal number is held, and insert the header.
5. `inventory.ReserveAndIssue` (FEFO) takes the stock and posts the cost journal; each line keeps the cost of its batches.
6. Insert lines and payment, post Dr Kas / Cr Penjualan (source type `sale`), and write one audit entry (entity `sale`, action `create`).

## Endpoints

All under `/api/v1/pos`.

| Method and path | `operationId` | Permission |
|---|---|---|
| `POST /sales/preview` | `PreviewSale` | `pos.sale.create` |
| `POST /sales` | `CreateSale` | `pos.sale.create` |
| `GET /sales` | `ListSales` | `pos.sale.read` |
| `GET /sales/{saleId}` | `GetSale` | `pos.sale.read` |

`ListSales` is newest first, paged with `limit` and `cursor`, with a search on the invoice number. Neither read returns the stock cost (that needs `stock.cost.read`).

`PreviewSale` writes nothing: per line the price, total, sellable stock in the smallest unit, and `blockedReason` (`not_sold` or `prescription`). Granted to Administrator so far: `pos.sale.create` (migration `20270102110000_pos_grant_sale_permissions.sql`) and `pos.sale.read` (`20270102111000_pos_grant_sale_read_permission.sql`).

## Screens

| Screen | Route | Permission | Notes |
|---|---|---|---|
| Kasir | `/pos` | `pos.sale.create` (also `ms.product.read` for the search) | Menu "Penjualan > Kasir". Laid out like the reference system (decided 2027-01-02): search and large total across the top, lines in a table (No., product, quantity, unit, price, sub total), payment panel on the right. Search has the focus; a pick adds the smallest unit with quantity 1 (a second pick adds one) and moves to the quantity; Enter returns to the search. Prices, totals, and stock come from `PreviewSale`. A line short of stock, needing a prescription, or not sold blocks paying. F2 opens the cash payment ("Uang pas", round amounts, change). The invoice number and change stay on screen after saving. One `clientRequestId` per cart. When a save gets no answer or a server failure, the cart locks and only "Coba simpan lagi" with the same request, or "Sudah saya periksa, mulai baru", is possible. The search needs `ms.product.read`. Made for typing: with a barcode scanner, the move to the quantity after a pick would have to change (decided 2027-01-02, no scanner yet) |
| Daftar penjualan | `/pos/sales` | `pos.sale.read` | Newest first, search by number, pager, CSV of the loaded rows, print |
| Detail penjualan | `/pos/sales/:saleId` | `pos.sale.read` | Read-only lines, total, money received, change; print. No cost, no cancelling, no history yet (Prompt 2.6) |

## Data model

All four tables belong to one company. Sales, lines, and payments are immutable: triggers reject `UPDATE`, `DELETE`, and `TRUNCATE`, and lines and payments can only be added in the transaction that posted the sale. The batches a sale took are its `stock_movements` (source type `sale`). Before go-live only, `docs/runbooks/reset-trial-data.md` erases them.

### `pos_sales`

| Column | Rule |
|---|---|
| `id`, `company_id` | UUIDv7; the company |
| `document_number` | `PJ/YYYY/MM/NNNNN`, unique per company |
| `status` | `posted` |
| `sale_date` | Date in Asia/Jakarta |
| `warehouse_id` | A warehouse of the company: where the stock left from |
| `is_pkp` | Whether PPN was charged, as set at the time of the sale |
| `client_request_id`, `client_created_at` | Unique per company, so a repeated request cannot sell twice; when the device made it |
| `created_at`, `created_by` | Server time and cashier; an empty actor means the system |

### `pos_sale_lines`

| Column | Rule |
|---|---|
| `id`, `company_id`, `sale_id`, `line_no` | The company must be that of the sale; the number is above zero and unique per sale |
| `product_id`, `unit_id` | As sold |
| `conversion_factor`, `quantity`, `base_quantity` | Frozen factor; quantity above zero; base = quantity × factor |
| `unit_price_amount` | Price of one unit at the time of the sale, above zero |
| `tax_rule_id`, `tax_rate_percent` | Empty and 0 when no PPN |
| `subtotal_amount`, `tax_amount`, `total_amount` | Without PPN, the PPN, and what is paid: total = subtotal + PPN, above zero |
| `is_tax_inclusive` | Whether the price already held PPN: quantity × price (2 decimals) is then the total, otherwise the subtotal |
| `cost_amount` | Cost of the batches the line took, 0 or more |

### `pos_sale_payments`

`id`, `company_id`, `sale_id`, `line_no`, `method` (`cash` only), `amount` (what pays the sale, above zero), and `tendered_amount` (money received, at least `amount`; the difference is the change).

### `pos_sale_sequences`

One row per `company_id` and `period` (first day of a month) with `last_number`.

## Rules and invariants

For every non-voided sale (property test):

```
total = sum(line_subtotal) - discount_total + service_fee + embalase_fee
        + additional_cost + tax_total + rounding_amount
sum(payments) >= total   (change = sum(payments) - total for cash)
```

How a prescription's own total enters this identity is decided with the `pharmacy` module and recorded here.

- Selling a controlled drug (`prescription`, `oot`, `psychotropic`, `narcotic`, `precursor` classes) requires a verified `prescription_ref`. Which classes and rules `Need APJ confirmation`.
- Sale, stock movements, and journal are one transaction. `inventory.ReserveAndIssue` posts cost of goods sold and inventory; `pos` posts only the money side (cash or bank, revenue, VAT).

## Reports

Sales report (by period, session, product, payment channel), gross profit per sale (sale amount minus batch cost).

## Public interface

`CreateSaleFromPrescription` (used by `pharmacy`), `GetSale`.

## Permissions

`pos.session.open|close`, `pos.sale.create|void|read`, `pos.sale.override_batch`, `pos.report.read`.

## Error codes

| Code | Status | Meaning |
|---|---|---|
| `PAYMENT_INSUFFICIENT` | 422 | The money received is less than the total. |
| `PRESCRIPTION_REQUIRED` | 422 | A prescription or controlled drug; `details.productId`. |
| `PRODUCT_NOT_SOLD` | 422 | The product is switched off for selling. |
| `PRICE_CHANGED` | 409 | The total is not the one expected; `details.totalAmount`. |
| `PRODUCT_NOT_FOUND` | 404 | A line names a product that does not exist. |
| `SALE_NOT_FOUND` | 404 | The company has no such sale. |
| `VALIDATION_FAILED` | 422 | Other invalid input; `details.field` names it. |

A sale also returns `INSUFFICIENT_STOCK` and `WAREHOUSE_NOT_FOUND` of `inventory`. Planned with cashier sessions: `SESSION_NOT_OPEN`. A repeated `client_request_id` returns the original sale, not an error.

## Deferred

Offline mode, customer receivables, membership/points, price tiers, bundles, WhatsApp receipts.
