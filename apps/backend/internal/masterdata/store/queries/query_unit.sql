-- Queries for units: a name and an active flag, scoped by company_id. Both
-- small masters share this shape (docs/modules/masterdata.md, "Product
-- categories and units"). A lookup is always scoped by the company, so an id of
-- another company is "not found".

-- name: GetUnitByID :one
SELECT sqlc.embed(u),
       created_by_user.display_name AS created_by_name,
       updated_by_user.display_name AS updated_by_name
FROM ms_units u
LEFT JOIN id_users created_by_user ON created_by_user.id = u.created_by
LEFT JOIN id_users updated_by_user ON updated_by_user.id = u.updated_by
WHERE u.id = $1
  AND u.company_id = $2;

-- name: ListUnits :many
-- Keyset pagination on (lower(name), id): pass the last name and id of the
-- previous page as after_name/after_id (NULL on the first page). search and
-- is_active are NULL for "no filter".
SELECT sqlc.embed(u),
       created_by_user.display_name AS created_by_name,
       updated_by_user.display_name AS updated_by_name
FROM ms_units u
LEFT JOIN id_users created_by_user ON created_by_user.id = u.created_by
LEFT JOIN id_users updated_by_user ON updated_by_user.id = u.updated_by
WHERE u.company_id = sqlc.arg('company_id')::uuid
  AND (sqlc.narg('search')::text IS NULL
        OR u.name ILIKE '%' || sqlc.narg('search')::text || '%')
  AND (sqlc.narg('is_active')::boolean IS NULL OR u.is_active = sqlc.narg('is_active')::boolean)
  AND (sqlc.narg('after_name')::text IS NULL
        OR (lower(u.name), u.id) > (lower(sqlc.narg('after_name')::text), sqlc.narg('after_id')::uuid))
ORDER BY lower(u.name), u.id
LIMIT sqlc.arg('page_size')::int;

-- name: InsertUnit :one
INSERT INTO ms_units (id, company_id, name, is_active, created_by, updated_by)
VALUES ($1, $2, $3, $4, $5, $6)
RETURNING id, company_id, name, is_active, created_at, created_by, updated_at, updated_by;

-- name: UpdateUnit :one
-- The company is part of the match, so a row of another company is never touched.
UPDATE ms_units
SET name = $3,
    is_active = $4,
    updated_by = $5,
    updated_at = now()
WHERE id = $1
  AND company_id = $2
RETURNING id, company_id, name, is_active, created_at, created_by, updated_at, updated_by;

-- name: GetUnitIDByLowerName :one
-- Resolves a unit name to its id for GetUnitConversion, which other modules call
-- with a name. The lookup is case-insensitive and scoped by the company.
SELECT id
FROM ms_units
WHERE company_id = $1
  AND lower(name) = lower($2);
