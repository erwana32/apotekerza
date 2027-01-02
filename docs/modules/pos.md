# Module: pos

Cashier sessions, sales, payments per channel, voids, and receipts.

- **Status:** In progress (Prompt 2.4: the sale tables and pricing rules; no API or screens yet)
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
| `VALIDATION_FAILED` | 422 | Other invalid input; `details.field` names it. |

Planned with the sale service: `INSUFFICIENT_STOCK`, `BATCH_EXPIRED`, `PRESCRIPTION_REQUIRED`. Planned with cashier sessions: `SESSION_NOT_OPEN`. A repeated `client_request_id` returns the original sale, not an error.

## Deferred

Offline mode, customer receivables, membership/points, price tiers, bundles, WhatsApp receipts.
