-- Queries for contacts: suppliers (including PBF) and customers. Patients and
-- doctors are not contacts; they belong to pharmacy.

-- name: GetContactByID :one
SELECT sqlc.embed(c),
       created_by_user.display_name AS created_by_name,
       updated_by_user.display_name AS updated_by_name
FROM masterdata_contacts c
LEFT JOIN identity_users created_by_user ON created_by_user.id = c.created_by
LEFT JOIN identity_users updated_by_user ON updated_by_user.id = c.updated_by
WHERE c.id = $1;

-- name: ListContacts :many
-- Keyset pagination on (lower(name), id) because a contact name is not unique.
-- Pass the last name and id of the previous page as after_name/after_id (NULL on
-- the first page). role filters and is_active are NULL for "no filter".
SELECT sqlc.embed(c),
       created_by_user.display_name AS created_by_name,
       updated_by_user.display_name AS updated_by_name
FROM masterdata_contacts c
LEFT JOIN identity_users created_by_user ON created_by_user.id = c.created_by
LEFT JOIN identity_users updated_by_user ON updated_by_user.id = c.updated_by
WHERE (sqlc.narg('search')::text IS NULL
        OR c.name ILIKE '%' || sqlc.narg('search')::text || '%')
  AND (sqlc.narg('is_supplier')::boolean IS NULL OR c.is_supplier = sqlc.narg('is_supplier')::boolean)
  AND (sqlc.narg('is_customer')::boolean IS NULL OR c.is_customer = sqlc.narg('is_customer')::boolean)
  AND (sqlc.narg('is_active')::boolean IS NULL OR c.is_active = sqlc.narg('is_active')::boolean)
  AND (sqlc.narg('after_name')::text IS NULL
        OR (lower(c.name), c.id) > (lower(sqlc.narg('after_name')::text), sqlc.narg('after_id')::uuid))
ORDER BY lower(c.name), c.id
LIMIT sqlc.arg('page_size')::int;

-- name: InsertContact :one
INSERT INTO masterdata_contacts (
    id, is_supplier, is_customer, is_pbf, name, address, phone, email, notes, is_active,
    created_by, updated_by
) VALUES (
    $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12
)
RETURNING id, is_supplier, is_customer, is_pbf, name, address, phone, email, notes,
          is_active, created_at, created_by, updated_at, updated_by;

-- name: UpdateContact :one
UPDATE masterdata_contacts
SET is_supplier = $2,
    is_customer = $3,
    is_pbf = $4,
    name = $5,
    address = $6,
    phone = $7,
    email = $8,
    notes = $9,
    is_active = $10,
    updated_by = $11,
    updated_at = now()
WHERE id = $1
RETURNING id, is_supplier, is_customer, is_pbf, name, address, phone, email, notes,
          is_active, created_at, created_by, updated_at, updated_by;
