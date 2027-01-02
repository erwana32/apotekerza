-- name: LockProducts :many
-- Held until the transaction ends, so a product cannot be changed while its
-- movements are written (the smallest unit locks with the first one). Locked in
-- id order, so two movements cannot deadlock here.
SELECT id, tracks_batch FROM ms_products
WHERE id = ANY(sqlc.arg(product_ids)::uuid[])
ORDER BY id
FOR SHARE;

-- name: GetDefaultWarehouseID :one
SELECT id FROM ms_warehouses WHERE company_id = sqlc.arg(company_id) AND is_default;

-- name: GetActiveWarehouseID :one
SELECT id FROM ms_warehouses
WHERE id = sqlc.arg(id) AND company_id = sqlc.arg(company_id) AND is_active;

-- name: InsertBatch :exec
INSERT INTO stock_batches
    (id, company_id, product_id, batch_number, expiry_date, batch_unit_cost, created_by)
VALUES
    (sqlc.arg(id), sqlc.arg(company_id), sqlc.arg(product_id), sqlc.narg(batch_number),
     sqlc.narg(expiry_date), sqlc.arg(batch_unit_cost), sqlc.narg(created_by));

-- name: InsertMovement :exec
INSERT INTO stock_movements
    (id, company_id, warehouse_id, product_id, batch_id, quantity, batch_unit_cost,
     value_amount, reason, movement_date, source_type, source_id, created_by,
     reverses_movement_id)
VALUES
    (sqlc.arg(id), sqlc.arg(company_id), sqlc.arg(warehouse_id), sqlc.arg(product_id),
     sqlc.arg(batch_id), sqlc.arg(quantity), sqlc.arg(batch_unit_cost),
     sqlc.arg(value_amount), sqlc.arg(reason), sqlc.arg(movement_date),
     sqlc.arg(source_type), sqlc.arg(source_id), sqlc.narg(created_by),
     sqlc.narg(reverses_movement_id));

-- name: GetTransactionIsolation :one
SELECT current_setting('transaction_isolation')::text AS isolation;

-- name: LockProductBatches :many
-- Locked in id order until the transaction ends, so two issues of the same
-- products wait for each other and cannot deadlock here.
SELECT id, product_id, expiry_date, batch_unit_cost, created_at
FROM stock_batches
WHERE company_id = sqlc.arg(company_id) AND product_id = ANY(sqlc.arg(product_ids)::uuid[])
ORDER BY id
FOR UPDATE;

-- name: ListBatchStock :many
SELECT batch_id, sum(quantity)::numeric AS quantity, sum(value_amount)::numeric AS value_amount
FROM stock_movements
WHERE company_id = sqlc.arg(company_id) AND warehouse_id = sqlc.arg(warehouse_id)
  AND batch_id = ANY(sqlc.arg(batch_ids)::uuid[])
GROUP BY batch_id;

-- name: ListReceiptMovements :many
SELECT id, warehouse_id, product_id, batch_id, quantity, batch_unit_cost, value_amount,
       movement_date
FROM stock_movements
WHERE company_id = sqlc.arg(company_id) AND source_type = sqlc.arg(source_type)
  AND source_id = sqlc.arg(source_id) AND reason = 'receipt'
ORDER BY id;

-- name: LockBatches :many
-- In id order, like LockProductBatches, so a reversal and an issue cannot
-- deadlock here.
SELECT id FROM stock_batches
WHERE company_id = sqlc.arg(company_id) AND id = ANY(sqlc.arg(batch_ids)::uuid[])
ORDER BY id
FOR UPDATE;

-- name: ListUsedProducts :many
-- Products of the batches that have any movement besides the given ones.
SELECT DISTINCT product_id FROM stock_movements
WHERE company_id = sqlc.arg(company_id) AND batch_id = ANY(sqlc.arg(batch_ids)::uuid[])
  AND NOT (id = ANY(sqlc.arg(movement_ids)::uuid[]))
ORDER BY product_id;

-- name: ListSourceJournalIDs :many
-- The journals a document posted, without reversals. finance owns the table
-- and writes the reversal (ADR-0001).
SELECT id FROM account_journal_entries
WHERE company_id = sqlc.arg(company_id) AND source_type = sqlc.arg(source_type)::text
  AND source_id = sqlc.arg(source_id)::uuid AND reverses_entry_id IS NULL;

-- name: ListProductBatches :many
-- Like LockProductBatches without the lock, for a figure that only informs.
SELECT id, product_id, expiry_date FROM stock_batches
WHERE company_id = sqlc.arg(company_id) AND product_id = ANY(sqlc.arg(product_ids)::uuid[]);
