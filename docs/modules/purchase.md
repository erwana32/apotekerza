# Module: purchase

Purchase orders (SP, per type), goods receipt, supplier invoices, returns, and supplier payments.

- **Status:** In progress (goods receipt only: receiving, Prompt 2.3, and cancelling, Prompt 2.7; the API and the list, new, and detail screens work)
- **Depends on:** `masterdata`, `inventory`, `finance`
- **Table prefix:** `purchase_` (one schema, ADR-0001)

## Responsibilities

- **Purchase order (SP)** with `order_type`: `regular` (Biasa: OTC), `general` (Umum: F&B, skincare, etc.), `precursor`, `oot`, `psychotropic`, `narcotic`, `medical_device` (Alkes). Numbering is a separate sequence per `order_type` per company. Printable (browser print) with company and APJ details.
- **Goods receipt:** batch number and expiry date are **mandatory** for batch-tracked products; a receipt without them is rejected. Calls `inventory.Receive`, which creates the stock movements and posts the journal to accounts payable in the same transaction (`docs/modules/inventory.md`, "Cost and journals"); `purchase` does not post that journal again.
- **Supplier invoice (faktur PBF)** matched to the receipt; payable in `finance`.
- **Returns** to the supplier create reversing stock movements.
- **Payments** to suppliers through `finance`.

## Goods receipt (minimal, Prompt 2.3)

Decided by the developer on 2027-01-01.

- Saving a receipt **posts** it: there is no draft. A wrong receipt is cancelled (see "Cancelling").
- The price is entered as the **total of each line**; a price per unit is only a preview. Zero is allowed (bonus goods).
- **PPN on purchases:** the line total is the full amount owed, PPN included, and all of it becomes stock cost. This is an assumption, `Needs APJ confirmation` (and an accountant): it overstates stock cost if the pharmacy is a PKP that credits input VAT, which would need a *PPN Masukan* account. A PKP will credit it instead (ADR-0012, not built yet).
- The receipt date is the server's date in Asia/Jakarta.
- The document number is `PB/YYYY/MM/NNNNN`, per company and month, without gaps.
- The supplier must be an active contact marked as a supplier; otherwise `SUPPLIER_REQUIRED`.
- A receipt has 1 to 100 lines. A line names a product, one of that product's units, a quantity above zero (at most 4 decimals), and a total of zero or more (at most 2 decimals). The quantity is stored in the entered unit and in the smallest unit.
- Spaces around the supplier reference and batch numbers are removed. Batch number, expiry date, and expired batches are checked by `inventory.Receive` (`docs/modules/inventory.md`).
- A line can only be added in the transaction that posted its receipt (`purchase_goods_receipt_lines_same_transaction`).

### Prices, discount, and PPN

Decided by the developer on 2027-01-01, following the reference system. `ReceiveGoods` takes `taxMode`, an optional corrected `taxAmount`, and per line `unitPrice`, `discountType`, and `discountValue`; the service computes the rest (`PriceReceipt`) and never takes a total or a rate from the client. The receipt answers with `subtotalAmount` (without PPN), `discountAmount`, `taxAmount`, and `totalAmount`. Every new line must have a unit price (the database enforces it); lines saved earlier have none. `PreviewGoodsReceipt` (permission `purchase.receipt.write`) runs the same calculation for the screen and writes nothing.

- Per line, rounded to 2 decimals half up: gross = quantity × unit price; discount = a percentage of the gross, or rupiah off the line; net = gross − discount.
- PPN at the rate of the product's tax rule (no rule, no PPN). `excluded`: PPN = net × rate, total = net + PPN. `included`: PPN = net × rate ÷ (100 + rate), total = net. `none`: no PPN.
- The PPN of the receipt may be corrected to match the supplier's invoice by **at most Rp 100**. The difference is shared by the taxed lines in proportion, and what rounding leaves goes to the largest.
- The total of a line, PPN included, becomes the cost of the stock and the payable (the pharmacy is assumed not to be a PKP: `Needs APJ confirmation` and an accountant).

### Invoice header and payment

Decided by the developer on 2027-01-01.

- `orderReference` (number of the SP, free text until SPs exist), `notes`, `invoiceDate` (the receipt date if absent) and `receiptDate` (today if absent). Neither date may be after today or more than a year before it. A batch that has expired by today is refused (`BATCH_EXPIRED`), also on an earlier receipt date. The receipt date is the date of the stock, the journal, and the month of the number, so a receipt may be entered for an earlier day. There is no closed period yet.
- `warehouseId`: an active warehouse of the company; the default one if absent (`WAREHOUSE_NOT_FOUND`). The header records the warehouse used; receipts saved before show the warehouse of their stock movements.
- `paymentMethod`: `credit` credits Hutang Dagang and needs `termDays` (1 to 365; due date = invoice date + term); `cash` credits Kas at once. Nothing checks that Kas has enough. Suppliers have no stored term yet, so it is typed.
- Invoice discount (`percent` or `amount`): shared over the lines in proportion, **before** PPN. Shares are whole cents: rounded down, the cents left go to the largest remainders.
- Other costs and cashback: their difference is shared over the lines in proportion to their amount **after** PPN. A line's `costAmount` = `totalAmount` + share; it is the cost of the stock and what is owed. Treating cashback as a reduction: `Needs APJ confirmation` and an accountant.
- `subtotalAmount` is the lines after their own discounts, as typed.
- Columns: `order_reference`, `invoice_date`, `warehouse_id`, `notes`, `payment_method`, `term_days`, `due_date`, `discount_type`, `discount_value`, `other_cost_amount`, `cashback_amount`; on lines `invoice_discount_amount`, `other_amount`. Receipts saved earlier have them empty.

### Posting

`ReceiveGoods` does all of this in one transaction, so everything is written or nothing:

1. A `clientRequestId` that already posted a receipt returns that receipt; the new input is ignored. If the same request arrives twice at once, the second one rolls back completely and returns the first.
2. Check the input and the supplier.
3. Lock the products (`FOR SHARE`, in id order), then read their unit factors.
4. Take the next number of the month.
5. Insert the header, call `inventory.Receive` (batches, movements, and the journal to accounts payable, described "Penerimaan barang <number> - <supplier>"), and insert the lines.
6. Write one audit entry (entity `goods_receipt`, action `create`: number, supplier name, supplier reference, total).

### Cancelling

Decided by the developer on 2027-01-01 (Prompt 2.7). `CancelGoodsReceipt` takes a reason (trimmed, 1 to 200 characters) and does all of this in one transaction:

1. Lock the receipt header. A cancelled one is `GOODS_RECEIPT_ALREADY_CANCELLED`.
2. Call `inventory.ReverseReceipt`: reversing movements and the reversing journal, described "Pembatalan penerimaan barang <number> - <supplier>", both dated today in Asia/Jakarta. It refuses with `STOCK_ALREADY_USED` when any stock of the receipt's batches has moved; returning such goods to the supplier is a later phase.
3. Mark the header `cancelled` with the reason and who.
4. Write one audit entry (entity `goods_receipt`, action `cancel`: number, status, reason).

A cancelled receipt keeps its number, lines, and amounts. A replayed `clientRequestId` of it returns the cancelled receipt.

Cancelling a cash receipt debits Kas: the books then say the supplier gave the money back, so cancel one only when that is so. Supplier payments do not exist yet; when they do, a paid receipt must be refused.

### Data model

Lines are immutable: triggers reject `UPDATE`, `DELETE`, and `TRUNCATE`. The header rejects `DELETE` and `TRUNCATE` too, and allows one change: `posted` to `cancelled`, filling the three cancellation columns and nothing else (`purchase_goods_receipts_cancel_only`, which also refuses a receipt inserted as cancelled). Before go-live only, `docs/runbooks/reset-trial-data.md` erases them.

#### `purchase_goods_receipts`

| Column | Rule |
|---|---|
| `id`, `company_id` | UUIDv7; the company |
| `document_number` | `PB/YYYY/MM/NNNNN`, unique per company |
| `status` | `posted` or `cancelled` |
| `cancelled_at`, `cancelled_by` | When and who; set by the database time, and an empty actor means the system. Only on a cancelled receipt |
| `cancel_reason` | Required on a cancelled receipt, trimmed, 1 to 200 characters |
| `receipt_date` | Date in Asia/Jakarta |
| `supplier_id` | A contact |
| `supplier_reference` | Optional delivery note or invoice number of the supplier, trimmed, 1 to 50 characters |
| `client_request_id` | Unique per company, so a repeated request cannot receive twice |
| `tax_mode` | How the typed prices relate to PPN: `excluded`, `included`, or `none`; `none` for receipts saved before prices were recorded |
| `created_at`, `created_by` | When and who; an empty actor means the system |
| `input_tax_treatment` | `capitalised` (PPN is part of the stock cost; every receipt so far) or `credited` (ADR-0012, not written yet) |
| `supplier_tax_invoice_number`, `supplier_tax_invoice_date` | Set together, number trimmed, 1 to 30 characters; required when `credited` |

#### `purchase_goods_receipt_lines`

| Column | Rule |
|---|---|
| `id`, `company_id`, `goods_receipt_id` | The company must be that of the header |
| `line_no` | Above zero, unique per receipt |
| `product_id`, `unit_id` | The product and the unit as entered |
| `conversion_factor` | Whole number of smallest units in that unit, at least 1, copied at receipt time |
| `quantity` | In the entered unit, above zero |
| `base_quantity` | In the smallest unit; always `quantity × conversion_factor` |
| `total_amount` | `numeric(18,2)`, never negative: what is owed for the line, PPN included. With a unit price it equals quantity × price (2 decimals) less the discount, plus the PPN when the price excluded it |
| `unit_price_amount` | Price of one entered unit, never negative; empty on lines saved before it was recorded |
| `discount_type`, `discount_value` | What was typed: `percent` (0 to 100) or `amount` (rupiah off the whole line, an assumption: the reference system's rupiah discount was not tried) |
| `discount_amount` | The discount in rupiah, never above quantity × price |
| `tax_rule_id`, `tax_rate_percent` | The product's tax rule and its rate at receipt time; no rule means no PPN |
| `tax_amount` | The PPN of the line, never above the total |
| `input_tax_amount` | PPN claimed back: 0 while capitalised, never above `tax_amount` |
| `cost_amount` | Computed by the database: `total_amount + other_amount - input_tax_amount`, never negative |
| `batch_id` | The batch this line created, of the same company and product; one batch per line. Batch number and expiry date are read from it |

#### `purchase_goods_receipt_sequences`

One row per `company_id` and `period` (first day of a month) with `last_number`.

## SP approval (not in version 1)

SP approval by role (e.g. only the APJ for narcotics/psychotropics/precursors/OOT) is **not developed yet**. The design keeps `order_type` on every SP and a `status` field (shared vocabulary of ADR-0010: `draft`, `confirmed`, `cancelled`) with room for an approval step, so the workflow can be added without reshaping data. Which types require which approver `Needs APJ confirmation`.

## Defecta, cart, and purchase plan

The **Defecta** (buku/daftar defecta) is the list of drugs, medical devices, and other goods whose stock is low or empty, so they can be re-ordered. Defined by the developer (2026-11-25): it shows each product with `min_stock`, `max_stock`, last supplier, quantity on order (*sedang dipesan*), and quantity in the cart (*dalam keranjang*), plus a **Buy** button. Buying a row lets the user choose the supplier and the quantity and adds it to the cart; saving the cart automatically creates **draft purchase plans** (*rencana pembelian*).

Ownership: the Defecta, cart, and purchase plan belong to `purchase`. Stock comes from a join on the `stock_*` tables of `inventory`, `min_stock`/`max_stock` from `ms_products`, last supplier and quantity on order from `purchase`'s own data. A purchase plan is not an SP: it is a draft that a person later turns into SP(s).

The first two items below (which rows show, suggested quantity) are **decided** because they follow from `min_stock`/`max_stock`. The rest are **accepted provisionally** (the developer chose to follow the recommendations for now, 2026-11-25) and will be detailed in the Phase 5 PRD (`docs/prd/`). Until then, build as written:

- **Which rows show (decided):** products whose stock is at or below `min_stock`. Rows already covered by quantity on order (stock + on order above `min_stock`) are hidden by default and can be shown with a filter.
- **Suggested quantity (decided)** = `max_stock` − (stock + on order + in cart), never below zero, computed in the smallest unit and rounded up to the product's default purchase unit.
- **Stock** counts only batches that are not expired.
- **Last supplier** = supplier of the most recent goods receipt of the product.
- **Quantity on order** = ordered minus received, on `confirmed` SPs that are not fully received (how much is received comes from the goods receipts, not from an SP status). `draft` SPs and draft purchase plans do not count as ordered.
- **Cart**: one cart per user. Saving it creates one draft plan per chosen supplier. Draft plans are editable until converted.
- **Plan → SP conversion**: splits by supplier and by `order_type` (a plan line of a controlled class goes on the matching SP type). Which classes must be on separate SPs `Needs APJ confirmation`.

## Reports

Purchase report (by period, supplier, product, order type).

## Public interface

`CreatePurchaseOrder`, `ReceiveGoods`, `CancelGoodsReceipt`, `RegisterSupplierInvoice`, `ReturnToSupplier`, `ListDefecta`, `AddToDefectaCart`, `SaveDefectaCart`, `ConvertPlanToOrders`.

## Endpoints

All under `/api/v1/purchase`. Prompt 2.3.

| Method and path | `operationId` | Permission |
|---|---|---|
| `GET /goods-receipts` | `ListGoodsReceipts` | `purchase.receipt.read` |
| `POST /goods-receipts` | `ReceiveGoods` | `purchase.receipt.write` |
| `GET /goods-receipts/{goodsReceiptId}` | `GetGoodsReceipt` | `purchase.receipt.read` |
| `POST /goods-receipts/preview` | `PreviewGoodsReceipt` | `purchase.receipt.write` |
| `POST /goods-receipts/{goodsReceiptId}/cancel` | `CancelGoodsReceipt` | `purchase.receipt.cancel` |

- `ReceiveGoods` answers 201 with the new receipt. A repeated `clientRequestId` answers 200 with the first receipt and ignores the new body.
- The list is newest first, paged with `limit` and `cursor`, with a search on document number, supplier reference, and supplier name, and a `supplierId` filter.

## Screens

In `apps/web/src/features/purchase/`, under the sidebar group "Pembelian".

| Screen | Route | Permission | Notes |
|---|---|---|---|
| Penerimaan barang (list) | `/purchase/goods-receipts` | `purchase.receipt.read` | Newest first, server search (number, supplier, reference), supplier filter (only with `ms.contact.read`), pager, CSV export of the loaded rows, print. No sorting. A status badge, with the reason under it on a cancelled receipt (also in the CSV) |
| Penerimaan barang baru | `/purchase/goods-receipts/new` | `purchase.receipt.write` (also `ms.contact.read` and `ms.product.read` for the pickers) | Active suppliers and the price mode ("Belum termasuk PPN" at first). One panel like a supplier's invoice: supplier (with "+" to add one, needs `ms.contact.write`), number, price mode; then invoice-like rows (boxes below 768 px): product, expiry date, batch, quantity, unit, purchase price, discount (% or Rp), tax, cost per smallest unit, sub total; then sub total and PPN on the right and the total in a bar at the bottom. A product is searched in the field under the rows (arrows and Enter); Enter moves to the next field. The amounts and the summary come from `PreviewGoodsReceipt`; "PPN di faktur" corrects the PPN. Saving computes once more, asks for confirmation with that total, then opens the detail. One `clientRequestId` per form; a replayed answer is said so. The supplier is searched by typing. Unsaved input is kept as a draft in this browser and offered again; Batal and saving discard it |
| Detail penerimaan barang | `/purchase/goods-receipts/:goodsReceiptId` | `purchase.receipt.read` | Read-only header, lines (price, discount, PPN, amount), and subtotal, discount, PPN, total. Older receipts show no unit price. With `purchase.receipt.cancel`, a posted receipt has "Batalkan penerimaan": a dialog that says what happens, warns about Kas for a cash receipt, and requires the reason. A `STOCK_ALREADY_USED` refusal names the product; if someone else cancelled first, the dialog closes and says so. A cancelled one shows the reason, who, and when. History arrives in Prompt 2.6 |

## Permissions

`purchase.order.read|write`, `purchase.receipt.read|write|cancel`, `purchase.invoice.read|write`, `purchase.report.read`, `purchase.defecta.read`, `purchase.plan.read|write`.

Granted to Administrator so far: `purchase.receipt.read` and `purchase.receipt.write` (migration `20270101091000_purchase_grant_receipt_permissions.sql`), and `purchase.receipt.cancel` (migration `20270101140000_purchase_grant_receipt_cancel_permission.sql`).

## Error codes

| Code | Status | Meaning |
|---|---|---|
| `SUPPLIER_REQUIRED` | 422 | No supplier, or the contact is unknown, inactive, or not a supplier. |
| `PRODUCT_NOT_FOUND` | 404 | A line names a product that does not exist. |
| `GOODS_RECEIPT_NOT_FOUND` | 404 | The company has no such receipt. |
| `GOODS_RECEIPT_ALREADY_CANCELLED` | 409 | The receipt is cancelled already. |
| `VALIDATION_FAILED` | 422 | Other invalid input; `details.field` names it. |

A goods receipt also returns the codes of `inventory.Receive`: `BATCH_REQUIRED`, `EXPIRY_REQUIRED`, `BATCH_EXPIRED`, `WAREHOUSE_NOT_FOUND`. Cancelling returns `STOCK_ALREADY_USED` of `inventory.ReverseReceipt`.

Planned for later phases: `ORDER_TYPE_INVALID`, `PLAN_ALREADY_CONVERTED`.

## Deferred

SP approval workflow, consignment, fully automatic ordering (the Defecta only suggests and creates drafts; a person converts a plan into SP(s)).
