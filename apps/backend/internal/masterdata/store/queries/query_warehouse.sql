-- Queries for warehouses: a name, an optional head, an active flag, and a
-- default flag, scoped by company_id. The default flag is read-only here: the
-- API never writes it; app code or a migration changes it in one transaction.

-- name: GetWarehouseByID :one
SELECT sqlc.embed(w),
       created_by_user.display_name AS created_by_name,
       updated_by_user.display_name AS updated_by_name
FROM ms_warehouses w
LEFT JOIN id_users created_by_user ON created_by_user.id = w.created_by
LEFT JOIN id_users updated_by_user ON updated_by_user.id = w.updated_by
WHERE w.id = $1
  AND w.company_id = $2;

-- name: ListWarehouses :many
-- Keyset pagination on (lower(name), id): pass the last name and id of the
-- previous page as after_name/after_id (NULL on the first page). search and
-- is_active are NULL for "no filter".
SELECT sqlc.embed(w),
       created_by_user.display_name AS created_by_name,
       updated_by_user.display_name AS updated_by_name
FROM ms_warehouses w
LEFT JOIN id_users created_by_user ON created_by_user.id = w.created_by
LEFT JOIN id_users updated_by_user ON updated_by_user.id = w.updated_by
WHERE w.company_id = sqlc.arg('company_id')::uuid
  AND (sqlc.narg('search')::text IS NULL
        OR w.name ILIKE '%' || sqlc.narg('search')::text || '%')
  AND (sqlc.narg('is_active')::boolean IS NULL OR w.is_active = sqlc.narg('is_active')::boolean)
  AND (sqlc.narg('after_name')::text IS NULL
        OR (lower(w.name), w.id) > (lower(sqlc.narg('after_name')::text), sqlc.narg('after_id')::uuid))
ORDER BY lower(w.name), w.id
LIMIT sqlc.arg('page_size')::int;

-- name: InsertWarehouse :one
-- is_default is always false on the API path; the seed sets the first default.
INSERT INTO ms_warehouses (id, company_id, name, head_name, is_active, is_default, created_by, updated_by)
VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
RETURNING id, company_id, name, head_name, is_active, is_default, created_at, created_by, updated_at, updated_by;

-- name: UpdateWarehouse :one
-- Full replace of the editable fields; is_default is never written here. The
-- company is part of the match, so a row of another company is never touched.
UPDATE ms_warehouses
SET name = $3,
    head_name = $4,
    is_active = $5,
    updated_by = $6,
    updated_at = now()
WHERE id = $1
  AND company_id = $2
RETURNING id, company_id, name, head_name, is_active, is_default, created_at, created_by, updated_at, updated_by;
