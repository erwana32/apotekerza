-- Queries for racks: a name and an active flag, scoped by company_id. A rack has
-- no warehouse column (decided 2026-12-03). A lookup is always scoped by the
-- company, so an id of another company is "not found".

-- name: GetRackByID :one
SELECT sqlc.embed(r),
       created_by_user.display_name AS created_by_name,
       updated_by_user.display_name AS updated_by_name
FROM ms_racks r
LEFT JOIN id_users created_by_user ON created_by_user.id = r.created_by
LEFT JOIN id_users updated_by_user ON updated_by_user.id = r.updated_by
WHERE r.id = $1
  AND r.company_id = $2;

-- name: ListRacks :many
-- Keyset pagination on (lower(name), id): pass the last name and id of the
-- previous page as after_name/after_id (NULL on the first page). search and
-- is_active are NULL for "no filter".
SELECT sqlc.embed(r),
       created_by_user.display_name AS created_by_name,
       updated_by_user.display_name AS updated_by_name
FROM ms_racks r
LEFT JOIN id_users created_by_user ON created_by_user.id = r.created_by
LEFT JOIN id_users updated_by_user ON updated_by_user.id = r.updated_by
WHERE r.company_id = sqlc.arg('company_id')::uuid
  AND (sqlc.narg('search')::text IS NULL
        OR r.name ILIKE '%' || sqlc.narg('search')::text || '%')
  AND (sqlc.narg('is_active')::boolean IS NULL OR r.is_active = sqlc.narg('is_active')::boolean)
  AND (sqlc.narg('after_name')::text IS NULL
        OR (lower(r.name), r.id) > (lower(sqlc.narg('after_name')::text), sqlc.narg('after_id')::uuid))
ORDER BY lower(r.name), r.id
LIMIT sqlc.arg('page_size')::int;

-- name: InsertRack :one
INSERT INTO ms_racks (id, company_id, name, is_active, created_by, updated_by)
VALUES ($1, $2, $3, $4, $5, $6)
RETURNING id, company_id, name, is_active, created_at, created_by, updated_at, updated_by;

-- name: UpdateRack :one
-- The company is part of the match, so a row of another company is never touched.
UPDATE ms_racks
SET name = $3,
    is_active = $4,
    updated_by = $5,
    updated_at = now()
WHERE id = $1
  AND company_id = $2
RETURNING id, company_id, name, is_active, created_at, created_by, updated_at, updated_by;
