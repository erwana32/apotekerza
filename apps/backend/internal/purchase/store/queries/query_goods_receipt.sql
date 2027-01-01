-- name: GetGoodsReceiptByRequestID :one
SELECT id, document_number FROM purchase_goods_receipts
WHERE company_id = sqlc.arg(company_id) AND client_request_id = sqlc.arg(client_request_id);

-- name: GetSupplierByID :one
SELECT name, is_supplier, is_active FROM ms_contacts WHERE id = sqlc.arg(id);

-- name: GetDefaultWarehouseOfCompany :one
SELECT id FROM ms_warehouses WHERE company_id = sqlc.arg(company_id) AND is_default;

-- name: LockProducts :many
-- The same lock inventory.Receive takes, taken before the units are read: the
-- smallest unit cannot change under a first receipt. In id order, so two
-- movements cannot deadlock here.
SELECT p.id, p.tax_rule_id, coalesce(t.rate_percent, 0)::numeric(5,2) AS tax_rate_percent
FROM ms_products p
LEFT JOIN ms_tax_rules t ON t.id = p.tax_rule_id
WHERE p.id = ANY(sqlc.arg(product_ids)::uuid[])
ORDER BY p.id
FOR SHARE OF p;

-- name: ListProductUnits :many
SELECT product_id, unit_id, conversion_factor FROM ms_product_units
WHERE product_id = ANY(sqlc.arg(product_ids)::uuid[]);

-- name: NextGoodsReceiptNumber :one
-- The row stays locked until the posting transaction ends, so numbers have no gaps.
INSERT INTO purchase_goods_receipt_sequences AS s (company_id, period, last_number)
VALUES (sqlc.arg(company_id), sqlc.arg(period), 1)
ON CONFLICT (company_id, period) DO UPDATE SET last_number = s.last_number + 1
RETURNING last_number;

-- name: InsertGoodsReceipt :exec
INSERT INTO purchase_goods_receipts
    (id, company_id, document_number, receipt_date, supplier_id, supplier_reference,
     client_request_id, created_by, tax_mode, order_reference, invoice_date, warehouse_id, notes,
     payment_method, term_days, due_date, discount_type, discount_value, other_cost_amount,
     cashback_amount)
VALUES
    (sqlc.arg(id), sqlc.arg(company_id), sqlc.arg(document_number), sqlc.arg(receipt_date),
     sqlc.arg(supplier_id), sqlc.narg(supplier_reference), sqlc.arg(client_request_id),
     sqlc.narg(created_by), sqlc.arg(tax_mode), sqlc.narg(order_reference), sqlc.arg(invoice_date)::date,
     sqlc.narg(warehouse_id), sqlc.narg(notes), sqlc.arg(payment_method), sqlc.narg(term_days),
     sqlc.narg(due_date), sqlc.arg(discount_type), sqlc.arg(discount_value),
     sqlc.arg(other_cost_amount), sqlc.arg(cashback_amount));

-- name: InsertGoodsReceiptLine :exec
INSERT INTO purchase_goods_receipt_lines
    (id, company_id, goods_receipt_id, line_no, product_id, unit_id, conversion_factor,
     quantity, base_quantity, total_amount, batch_id, unit_price_amount, discount_type,
     discount_value, discount_amount, tax_rule_id, tax_rate_percent, tax_amount,
     invoice_discount_amount, other_amount)
VALUES
    (sqlc.arg(id), sqlc.arg(company_id), sqlc.arg(goods_receipt_id), sqlc.arg(line_no),
     sqlc.arg(product_id), sqlc.arg(unit_id), sqlc.arg(conversion_factor), sqlc.arg(quantity),
     sqlc.arg(base_quantity), sqlc.arg(total_amount), sqlc.arg(batch_id),
     sqlc.arg(unit_price_amount)::numeric, sqlc.arg(discount_type), sqlc.arg(discount_value),
     sqlc.arg(discount_amount), sqlc.narg(tax_rule_id), sqlc.arg(tax_rate_percent),
     sqlc.arg(tax_amount), sqlc.arg(invoice_discount_amount), sqlc.arg(other_amount));

-- name: ListGoodsReceipts :many
-- Newest first: ids are UUIDv7, so id order is creation order. Pass the last id
-- of the previous page as after_id (NULL on the first page).
SELECT r.id, r.document_number, r.status, r.receipt_date, r.supplier_id, r.supplier_reference,
       r.created_at, r.created_by, c.name AS supplier_name, u.display_name AS created_by_name,
       r.cancel_reason, r.cancelled_at, r.cancelled_by, cu.display_name AS cancelled_by_name,
       (SELECT coalesce(sum(l.total_amount + l.other_amount), 0) FROM purchase_goods_receipt_lines l
        WHERE l.goods_receipt_id = r.id)::numeric(18,2) AS total_amount
FROM purchase_goods_receipts r
JOIN ms_contacts c ON c.id = r.supplier_id
LEFT JOIN id_users u ON u.id = r.created_by
LEFT JOIN id_users cu ON cu.id = r.cancelled_by
WHERE r.company_id = sqlc.arg(company_id)
  AND (sqlc.narg('search')::text IS NULL
        OR r.document_number ILIKE '%' || sqlc.narg('search')::text || '%'
        OR r.supplier_reference ILIKE '%' || sqlc.narg('search')::text || '%'
        OR c.name ILIKE '%' || sqlc.narg('search')::text || '%')
  AND (sqlc.narg('supplier_id')::uuid IS NULL OR r.supplier_id = sqlc.narg('supplier_id')::uuid)
  AND (sqlc.narg('after_id')::uuid IS NULL OR r.id < sqlc.narg('after_id')::uuid)
ORDER BY r.id DESC
LIMIT sqlc.arg('page_size')::int;

-- name: GetGoodsReceiptByID :one
SELECT r.id, r.document_number, r.status, r.receipt_date, r.supplier_id, r.supplier_reference,
       r.created_at, r.created_by, r.tax_mode, c.name AS supplier_name,
       u.display_name AS created_by_name, r.order_reference,
       coalesce(r.invoice_date, r.receipt_date)::date AS invoice_date, w.name AS warehouse_name, r.notes,
       r.payment_method, r.term_days, r.due_date, r.other_cost_amount, r.cashback_amount,
       r.cancel_reason, r.cancelled_at, r.cancelled_by, cu.display_name AS cancelled_by_name
FROM purchase_goods_receipts r
JOIN ms_contacts c ON c.id = r.supplier_id
LEFT JOIN id_users u ON u.id = r.created_by
LEFT JOIN id_users cu ON cu.id = r.cancelled_by
-- Receipts saved without a warehouse take it from their stock movements.
LEFT JOIN ms_warehouses w ON w.id = coalesce(r.warehouse_id,
    (SELECT m.warehouse_id FROM stock_movements m
     WHERE m.source_type = 'goods_receipt' AND m.source_id = r.id LIMIT 1))
WHERE r.id = sqlc.arg(id) AND r.company_id = sqlc.arg(company_id);

-- name: ListGoodsReceiptLines :many
SELECT l.line_no, l.product_id, p.code AS product_code, p.name AS product_name,
       l.unit_id, unit.name AS unit_name, l.conversion_factor, l.quantity, l.base_quantity,
       base.name AS base_unit_name, l.total_amount, b.batch_number, b.expiry_date,
       (l.unit_price_amount IS NOT NULL)::boolean AS has_unit_price,
       coalesce(l.unit_price_amount, 0)::numeric(18,2) AS unit_price, l.discount_type, l.discount_value, l.discount_amount,
       l.tax_rate_percent, l.tax_amount, l.invoice_discount_amount, l.other_amount
FROM purchase_goods_receipt_lines l
JOIN ms_products p ON p.id = l.product_id
JOIN ms_units unit ON unit.id = l.unit_id
JOIN ms_product_units smallest ON smallest.product_id = l.product_id AND smallest.conversion_factor = 1
JOIN ms_units base ON base.id = smallest.unit_id
JOIN stock_batches b ON b.id = l.batch_id
WHERE l.goods_receipt_id = sqlc.arg(goods_receipt_id)
ORDER BY l.line_no;

-- name: LockGoodsReceipt :one
-- Held until the transaction ends, so two cancellations of one receipt wait for
-- each other and the second sees it is cancelled.
SELECT r.status, r.document_number, c.name AS supplier_name
FROM purchase_goods_receipts r
JOIN ms_contacts c ON c.id = r.supplier_id
WHERE r.id = sqlc.arg(id) AND r.company_id = sqlc.arg(company_id)
FOR UPDATE OF r;

-- name: UpdateGoodsReceiptCancelled :exec
-- The database sets cancelled_at.
UPDATE purchase_goods_receipts
SET status = 'cancelled', cancelled_by = sqlc.narg(cancelled_by), cancel_reason = sqlc.arg(cancel_reason)::text
WHERE id = sqlc.arg(id) AND company_id = sqlc.arg(company_id);
