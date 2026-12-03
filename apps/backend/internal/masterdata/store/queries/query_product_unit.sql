-- Queries for a product's units. The smallest unit has conversion_factor 1 and
-- exactly one row per product may have it; the database enforces both the single
-- smallest unit and one row per unit of the master per product. The unit name is
-- not stored here: the reads join ms_units for its current name.

-- name: ListProductUnitsByProductID :many
SELECT pu.id, pu.product_id, pu.unit_id, u.name AS unit_name, pu.conversion_factor,
       pu.selling_price_amount, pu.created_at, pu.created_by, pu.updated_at, pu.updated_by
FROM ms_product_units pu
JOIN ms_units u ON u.id = pu.unit_id
WHERE pu.product_id = $1
ORDER BY pu.conversion_factor;

-- name: ListProductUnitsByProductIDs :many
-- One query for a page of products, so a product list does not run one query per
-- row. Results are grouped by product and ordered by factor inside each group.
SELECT pu.id, pu.product_id, pu.unit_id, u.name AS unit_name, pu.conversion_factor,
       pu.selling_price_amount, pu.created_at, pu.created_by, pu.updated_at, pu.updated_by
FROM ms_product_units pu
JOIN ms_units u ON u.id = pu.unit_id
WHERE pu.product_id = ANY(sqlc.arg('product_ids')::uuid[])
ORDER BY pu.product_id, pu.conversion_factor;

-- name: InsertProductUnit :one
INSERT INTO ms_product_units (
    id, product_id, unit_id, conversion_factor, selling_price_amount, created_by, updated_by
) VALUES ($1, $2, $3, $4, $5, $6, $7)
RETURNING id, product_id, unit_id, conversion_factor, selling_price_amount,
          created_at, created_by, updated_at, updated_by;

-- name: UpdateProductUnit :one
UPDATE ms_product_units
SET unit_id = $2,
    conversion_factor = $3,
    selling_price_amount = $4,
    updated_by = $5,
    updated_at = now()
WHERE id = $1
RETURNING id, product_id, unit_id, conversion_factor, selling_price_amount,
          created_at, created_by, updated_at, updated_by;

-- name: DeleteProductUnit :exec
-- Units are master data, not the append-only stock or journal book, so removing
-- a tier row is allowed. The service refuses to change or remove the smallest
-- unit once the product has stock movements.
DELETE FROM ms_product_units
WHERE id = $1;
