-- Queries for the product master. The SKU (code) is stored normalized (trimmed
-- and uppercased by the service), so ordering and the keyset comparison on code
-- are case-insensitive in practice.

-- name: LockProductForUpdate :one
-- Waits for a receipt that is writing the product's first movement
-- (inventory holds the row FOR SHARE), so the smallest-unit check sees it.
SELECT id FROM ms_products WHERE id = $1 FOR NO KEY UPDATE;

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
-- Keyset pagination on (key_text, key_number, code): sort picks which key holds
-- the value ('name', 'sellingPrice', 'referenceCost'; anything else is the code),
-- the other key is constant, and the unique code breaks ties. Pass the three
-- values of the previous page's last row as after_* (NULL for the first page).
-- The caller asks for one row more than the page size to know whether another
-- page exists. Every filter is NULL for "no filter"; category_id keeps the
-- products that have that category. The selling price is that of the smallest
-- unit (conversion factor 1).
SELECT sqlc.embed(p),
       k.key_text,
       k.key_number,
       created_by_user.display_name AS created_by_name,
       updated_by_user.display_name AS updated_by_name,
       r.name AS rack_name
FROM ms_products p
LEFT JOIN id_users created_by_user ON created_by_user.id = p.created_by
LEFT JOIN id_users updated_by_user ON updated_by_user.id = p.updated_by
LEFT JOIN ms_racks r ON r.id = p.rack_id
LEFT JOIN ms_product_units su ON su.product_id = p.id AND su.conversion_factor = 1
CROSS JOIN LATERAL (
    SELECT (CASE sqlc.arg('sort')::text
                WHEN 'name' THEN lower(p.name)
                WHEN 'sellingPrice' THEN ''
                WHEN 'referenceCost' THEN ''
                ELSE p.code
            END)::text AS key_text,
           (CASE sqlc.arg('sort')::text
                WHEN 'sellingPrice' THEN COALESCE(su.selling_price_amount, 0)
                WHEN 'referenceCost' THEN p.reference_cost_amount
                ELSE 0
            END)::numeric AS key_number
) k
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
  AND (sqlc.narg('min_selling_price')::numeric IS NULL OR su.selling_price_amount >= sqlc.narg('min_selling_price')::numeric)
  AND (sqlc.narg('max_selling_price')::numeric IS NULL OR su.selling_price_amount <= sqlc.narg('max_selling_price')::numeric)
  AND (sqlc.narg('min_reference_cost')::numeric IS NULL OR p.reference_cost_amount >= sqlc.narg('min_reference_cost')::numeric)
  AND (sqlc.narg('max_reference_cost')::numeric IS NULL OR p.reference_cost_amount <= sqlc.narg('max_reference_cost')::numeric)
  AND (sqlc.narg('after_code')::text IS NULL
        OR CASE WHEN sqlc.arg('descending')::boolean
             THEN (k.key_text, k.key_number, p.code)
                  < (sqlc.narg('after_text')::text, sqlc.narg('after_number')::numeric, sqlc.narg('after_code')::text)
             ELSE (k.key_text, k.key_number, p.code)
                  > (sqlc.narg('after_text')::text, sqlc.narg('after_number')::numeric, sqlc.narg('after_code')::text)
           END)
ORDER BY
    CASE WHEN NOT sqlc.arg('descending')::boolean THEN k.key_text END ASC,
    CASE WHEN NOT sqlc.arg('descending')::boolean THEN k.key_number END ASC,
    CASE WHEN NOT sqlc.arg('descending')::boolean THEN p.code END ASC,
    CASE WHEN sqlc.arg('descending')::boolean THEN k.key_text END DESC,
    CASE WHEN sqlc.arg('descending')::boolean THEN k.key_number END DESC,
    CASE WHEN sqlc.arg('descending')::boolean THEN p.code END DESC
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
