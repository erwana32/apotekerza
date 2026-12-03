-- Queries for the link between products and categories (ms_products_categories)
-- and for checking the ids a product request refers to. The link has a composite
-- primary key and no audit columns; a change to a product's categories is
-- audited on the product itself.

-- name: ListProductCategoryRefsByProductIDs :many
-- One query for a page of products. The current name of the category is read by
-- the join, so a rename shows everywhere at once.
SELECT pc.product_id, c.id AS category_id, c.name AS category_name, c.is_active
FROM ms_products_categories pc
JOIN ms_product_categories c ON c.id = pc.category_id
WHERE pc.product_id = ANY(sqlc.arg('product_ids')::uuid[])
ORDER BY pc.product_id, lower(c.name), c.id;

-- name: DeleteProductCategoryLinks :exec
DELETE FROM ms_products_categories
WHERE product_id = $1;

-- name: InsertProductCategoryLink :exec
INSERT INTO ms_products_categories (product_id, category_id)
VALUES ($1, $2);

-- name: ListProductCategoriesForCheck :many
-- The categories of the company among the given ids: an id missing from the
-- result is unknown or belongs to another company (PRODUCT_CATEGORY_NOT_FOUND).
SELECT id, name, is_active
FROM ms_product_categories
WHERE company_id = $1
  AND id = ANY(sqlc.arg('ids')::uuid[]);

-- name: ListUnitsForCheck :many
-- The units of the company among the given ids (UNIT_NOT_FOUND for a missing id).
SELECT id, name, is_active
FROM ms_units
WHERE company_id = $1
  AND id = ANY(sqlc.arg('ids')::uuid[]);
