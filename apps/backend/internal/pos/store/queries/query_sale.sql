-- name: GetSaleByRequestID :one
SELECT id FROM pos_sales
WHERE company_id = sqlc.arg(company_id) AND client_request_id = sqlc.arg(client_request_id);

-- name: LockSaleProducts :many
-- Held until the transaction ends, in id order, the lock inventory takes too: a
-- product cannot change between reading its price and issuing its stock.
SELECT id, drug_class, requires_prescription, is_sold FROM ms_products
WHERE id = ANY(sqlc.arg(product_ids)::uuid[])
ORDER BY id
FOR SHARE;

-- name: ListSaleProducts :many
SELECT id, drug_class, requires_prescription, is_sold FROM ms_products
WHERE id = ANY(sqlc.arg(product_ids)::uuid[]);

-- name: ListSaleUnits :many
SELECT pu.product_id, pu.unit_id, pu.conversion_factor, pu.selling_price_amount, u.name
FROM ms_product_units pu
JOIN ms_units u ON u.id = pu.unit_id
WHERE pu.product_id = ANY(sqlc.arg(product_ids)::uuid[]);

-- name: GetSaleWarehouse :one
SELECT id FROM ms_warehouses WHERE company_id = sqlc.arg(company_id) AND is_default;

-- name: NextSaleNumber :one
-- The row stays locked until the posting transaction ends, so numbers have no gaps.
INSERT INTO pos_sale_sequences AS s (company_id, period, last_number)
VALUES (sqlc.arg(company_id), sqlc.arg(period), 1)
ON CONFLICT (company_id, period) DO UPDATE SET last_number = s.last_number + 1
RETURNING last_number;

-- name: InsertSale :exec
INSERT INTO pos_sales
    (id, company_id, document_number, sale_date, warehouse_id, client_request_id,
     client_created_at, created_by)
VALUES
    (sqlc.arg(id), sqlc.arg(company_id), sqlc.arg(document_number), sqlc.arg(sale_date),
     sqlc.arg(warehouse_id), sqlc.arg(client_request_id), sqlc.arg(client_created_at),
     sqlc.narg(created_by));

-- name: InsertSaleLine :exec
INSERT INTO pos_sale_lines
    (id, company_id, sale_id, line_no, product_id, unit_id, conversion_factor, quantity,
     base_quantity, unit_price_amount, subtotal_amount, tax_amount, total_amount,
     is_tax_inclusive, cost_amount)
VALUES
    (sqlc.arg(id), sqlc.arg(company_id), sqlc.arg(sale_id), sqlc.arg(line_no),
     sqlc.arg(product_id), sqlc.arg(unit_id), sqlc.arg(conversion_factor), sqlc.arg(quantity),
     sqlc.arg(base_quantity), sqlc.arg(unit_price_amount), sqlc.arg(subtotal_amount),
     sqlc.arg(tax_amount), sqlc.arg(total_amount), true, sqlc.arg(cost_amount));

-- name: InsertSalePayment :exec
INSERT INTO pos_sale_payments
    (id, company_id, sale_id, line_no, method, amount, tendered_amount)
VALUES
    (sqlc.arg(id), sqlc.arg(company_id), sqlc.arg(sale_id), 1, 'cash', sqlc.arg(amount),
     sqlc.arg(tendered_amount));

-- name: GetSaleByID :one
SELECT s.id, s.document_number, s.status, s.sale_date, s.created_at, s.created_by,
       u.display_name AS created_by_name,
       (SELECT coalesce(sum(p.tendered_amount), 0) FROM pos_sale_payments p WHERE p.sale_id = s.id)::numeric(18,2) AS tendered_amount
FROM pos_sales s
LEFT JOIN id_users u ON u.id = s.created_by
WHERE s.id = sqlc.arg(id) AND s.company_id = sqlc.arg(company_id);

-- name: ListSaleLines :many
SELECT l.line_no, l.product_id, p.code AS product_code, p.name AS product_name, l.unit_id,
       unit.name AS unit_name, l.conversion_factor, l.quantity, l.base_quantity,
       l.unit_price_amount, l.subtotal_amount, l.tax_amount, l.total_amount
FROM pos_sale_lines l
JOIN ms_products p ON p.id = l.product_id
JOIN ms_units unit ON unit.id = l.unit_id
WHERE l.sale_id = sqlc.arg(sale_id)
ORDER BY l.line_no;

-- name: ListSales :many
-- Newest first: ids are UUIDv7, so id order is creation order. Pass the last id
-- of the previous page as after_id (NULL on the first page).
SELECT s.id, s.document_number, s.status, s.sale_date, s.created_at, s.created_by,
       u.display_name AS created_by_name,
       (SELECT coalesce(sum(l.total_amount), 0) FROM pos_sale_lines l WHERE l.sale_id = s.id)::numeric(18,2) AS total_amount
FROM pos_sales s
LEFT JOIN id_users u ON u.id = s.created_by
WHERE s.company_id = sqlc.arg(company_id)
  AND (sqlc.narg('search')::text IS NULL OR s.document_number ILIKE '%' || sqlc.narg('search')::text || '%')
  AND (sqlc.narg('after_id')::uuid IS NULL OR s.id < sqlc.narg('after_id')::uuid)
ORDER BY s.id DESC
LIMIT sqlc.arg('page_size')::int;
