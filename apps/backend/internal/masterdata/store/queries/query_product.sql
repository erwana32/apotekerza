-- Queries for the product master. The SKU (code) is stored normalized (trimmed
-- and uppercased by the service), so ordering and the keyset comparison on code
-- are case-insensitive in practice.

-- name: GetProductByID :one
-- The actor columns store a user id; the display name is read in the same query
-- so a detail screen shows "Diubah oleh" without a second round trip.
SELECT sqlc.embed(p),
       created_by_user.display_name AS created_by_name,
       updated_by_user.display_name AS updated_by_name,
       r.name AS rack_name
FROM ms_products p
LEFT JOIN id_users created_by_user ON created_by_user.id = p.created_by
LEFT JOIN id_users updated_by_user ON updated_by_user.id = p.updated_by
LEFT JOIN ms_racks r ON r.id = p.rack_id
WHERE p.id = $1;

-- name: ListProducts :many
-- Keyset pagination on the unique code: pass the last code of the previous page
-- as after_code (NULL for the first page). The caller asks for one row more than
-- the page size to know whether another page exists. Every filter is NULL for
-- "no filter"; category_id keeps the products that have that category.
SELECT sqlc.embed(p),
       created_by_user.display_name AS created_by_name,
       updated_by_user.display_name AS updated_by_name,
       r.name AS rack_name
FROM ms_products p
LEFT JOIN id_users created_by_user ON created_by_user.id = p.created_by
LEFT JOIN id_users updated_by_user ON updated_by_user.id = p.updated_by
LEFT JOIN ms_racks r ON r.id = p.rack_id
WHERE (sqlc.narg('search')::text IS NULL
        OR p.name ILIKE '%' || sqlc.narg('search')::text || '%'
        OR p.code ILIKE '%' || sqlc.narg('search')::text || '%'
        OR p.barcode ILIKE '%' || sqlc.narg('search')::text || '%'
        OR p.manufacturer ILIKE '%' || sqlc.narg('search')::text || '%'
        OR p.active_ingredient ILIKE '%' || sqlc.narg('search')::text || '%')
  AND (sqlc.narg('product_type')::text IS NULL OR p.product_type = sqlc.narg('product_type')::text)
  AND (sqlc.narg('drug_class')::text IS NULL OR p.drug_class = sqlc.narg('drug_class')::text)
  AND (sqlc.narg('is_sold')::boolean IS NULL OR p.is_sold = sqlc.narg('is_sold')::boolean)
  AND (sqlc.narg('category_id')::uuid IS NULL
        OR EXISTS (SELECT 1 FROM ms_products_categories pc
                   WHERE pc.product_id = p.id AND pc.category_id = sqlc.narg('category_id')::uuid))
  AND (sqlc.narg('rack_id')::uuid IS NULL OR p.rack_id = sqlc.narg('rack_id')::uuid)
  AND (sqlc.narg('after_code')::text IS NULL OR p.code > sqlc.narg('after_code')::text)
ORDER BY p.code
LIMIT sqlc.arg('page_size')::int;

-- name: ProductHasStockMovements :one
-- Whether the product already has any stock movement decides if its smallest
-- unit is locked (docs/modules/masterdata.md). stock_movements does
-- not exist until Phase 2; the function returns false until it does.
SELECT ms_product_has_stock_movements(sqlc.arg('product_id')::uuid);

-- name: InsertProduct :one
INSERT INTO ms_products (
    id, code, name, manufacturer, product_type, drug_class,
    requires_prescription, tracks_batch, barcode, tax_rule_id,
    reference_cost_amount, het_amount, min_stock, max_stock, buy_period_days,
    active_ingredient, dosage_form, rack_id, is_sold,
    registration_number, indication, notes,
    created_by, updated_by
) VALUES (
    $1, $2, $3, $4, $5, $6,
    $7, $8, $9, $10,
    $11, $12, $13, $14, $15,
    $16, $17, $18, $19,
    $20, $21, $22,
    $23, $24
)
-- The columns are listed in the order of the table (rack_id was added last by
-- a migration), so sqlc returns the model struct.
RETURNING id, code, name, manufacturer, product_type, drug_class,
          requires_prescription, tracks_batch, barcode, tax_rule_id,
          reference_cost_amount, het_amount, min_stock, max_stock, buy_period_days,
          active_ingredient, dosage_form, is_sold,
          registration_number, indication, notes, created_at, created_by,
          updated_at, updated_by, rack_id;

-- name: UpdateProduct :one
-- parent fields (created_at) never change; updated_at is set here so every
-- writer records the same server time.
UPDATE ms_products
SET code = $2,
    name = $3,
    manufacturer = $4,
    product_type = $5,
    drug_class = $6,
    requires_prescription = $7,
    tracks_batch = $8,
    barcode = $9,
    tax_rule_id = $10,
    reference_cost_amount = $11,
    het_amount = $12,
    min_stock = $13,
    max_stock = $14,
    buy_period_days = $15,
    active_ingredient = $16,
    dosage_form = $17,
    rack_id = $18,
    is_sold = $19,
    registration_number = $20,
    indication = $21,
    notes = $22,
    updated_by = $23,
    updated_at = now()
WHERE id = $1
-- The columns are listed in the order of the table (rack_id was added last by
-- a migration), so sqlc returns the model struct.
RETURNING id, code, name, manufacturer, product_type, drug_class,
          requires_prescription, tracks_batch, barcode, tax_rule_id,
          reference_cost_amount, het_amount, min_stock, max_stock, buy_period_days,
          active_ingredient, dosage_form, is_sold,
          registration_number, indication, notes, created_at, created_by,
          updated_at, updated_by, rack_id;
