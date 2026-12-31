-- name: GetProductTracksBatch :one
SELECT tracks_batch FROM ms_products WHERE id = sqlc.arg(id);

-- name: GetDefaultWarehouseID :one
SELECT id FROM ms_warehouses WHERE company_id = sqlc.arg(company_id) AND is_default;

-- name: InsertBatch :exec
INSERT INTO stock_batches
    (id, company_id, product_id, batch_number, expiry_date, batch_unit_cost, created_by)
VALUES
    (sqlc.arg(id), sqlc.arg(company_id), sqlc.arg(product_id), sqlc.narg(batch_number),
     sqlc.narg(expiry_date), sqlc.arg(batch_unit_cost), sqlc.narg(created_by));

-- name: InsertMovement :exec
INSERT INTO stock_movements
    (id, company_id, warehouse_id, product_id, batch_id, quantity, batch_unit_cost,
     value_amount, reason, movement_date, source_type, source_id, created_by)
VALUES
    (sqlc.arg(id), sqlc.arg(company_id), sqlc.arg(warehouse_id), sqlc.arg(product_id),
     sqlc.arg(batch_id), sqlc.arg(quantity), sqlc.arg(batch_unit_cost),
     sqlc.arg(value_amount), sqlc.arg(reason), sqlc.arg(movement_date),
     sqlc.arg(source_type), sqlc.arg(source_id), sqlc.narg(created_by));
