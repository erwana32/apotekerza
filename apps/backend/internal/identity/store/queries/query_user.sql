-- name: GetUserByID :one
-- The read path (detail and update): the actor columns store a user id, and the
-- display name is read with the row so a screen can show "Diubah oleh".
SELECT sqlc.embed(u),
       created_by_user.display_name AS created_by_name,
       updated_by_user.display_name AS updated_by_name
FROM identity_users u
LEFT JOIN identity_users created_by_user ON created_by_user.id = u.created_by
LEFT JOIN identity_users updated_by_user ON updated_by_user.id = u.updated_by
WHERE u.id = $1;

-- name: GetUserByUsername :one
SELECT id, company_id, username, password_hash, display_name, is_active,
       created_at, updated_at, created_by, updated_by
FROM identity_users
WHERE username = $1;

-- name: ListUsers :many
-- Keyset pagination on the unique username: pass the last username of the
-- previous page as after_username (NULL for the first page). The caller asks
-- for one row more than the page size to know whether another page exists.
-- search is NULL for no filter.
SELECT sqlc.embed(u),
       created_by_user.display_name AS created_by_name,
       updated_by_user.display_name AS updated_by_name
FROM identity_users u
LEFT JOIN identity_users created_by_user ON created_by_user.id = u.created_by
LEFT JOIN identity_users updated_by_user ON updated_by_user.id = u.updated_by
WHERE (sqlc.narg('search')::text IS NULL
        OR u.username ILIKE '%' || sqlc.narg('search')::text || '%')
  AND (sqlc.narg('after_username')::text IS NULL OR u.username > sqlc.narg('after_username')::text)
ORDER BY u.username
LIMIT sqlc.arg('page_size')::int;

-- name: InsertUser :one
INSERT INTO identity_users (
    id, company_id, username, password_hash, display_name, is_active, created_by, updated_by
)
VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
RETURNING id, company_id, username, password_hash, display_name, is_active,
          created_at, updated_at, created_by, updated_by;

-- name: UpdateUser :one
UPDATE identity_users
SET display_name = $2,
    is_active = $3,
    updated_by = $4,
    updated_at = now()
WHERE id = $1
RETURNING id, company_id, username, password_hash, display_name, is_active,
          created_at, updated_at, created_by, updated_by;

-- name: UpdateUserPasswordHash :one
UPDATE identity_users
SET password_hash = $2,
    updated_by = $3,
    updated_at = now()
WHERE id = $1
RETURNING id, company_id, username, password_hash, display_name, is_active,
          created_at, updated_at, created_by, updated_by;
