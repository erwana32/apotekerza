-- name: GetAccessGroupByID :one
SELECT sqlc.embed(g),
       created_by_user.display_name AS created_by_name,
       updated_by_user.display_name AS updated_by_name
FROM identity_access_groups g
LEFT JOIN identity_users created_by_user ON created_by_user.id = g.created_by
LEFT JOIN identity_users updated_by_user ON updated_by_user.id = g.updated_by
WHERE g.id = $1;

-- name: ListAccessGroups :many
-- Keyset pagination on the unique name (groups are global): pass the last name
-- of the previous page as after_name (NULL for the first page). The caller asks
-- for one row more than the page size. search is NULL for no filter.
SELECT sqlc.embed(g),
       created_by_user.display_name AS created_by_name,
       updated_by_user.display_name AS updated_by_name
FROM identity_access_groups g
LEFT JOIN identity_users created_by_user ON created_by_user.id = g.created_by
LEFT JOIN identity_users updated_by_user ON updated_by_user.id = g.updated_by
WHERE (sqlc.narg('search')::text IS NULL
        OR g.name ILIKE '%' || sqlc.narg('search')::text || '%')
  AND (sqlc.narg('after_name')::text IS NULL OR g.name > sqlc.narg('after_name')::text)
ORDER BY g.name
LIMIT sqlc.arg('page_size')::int;

-- name: InsertAccessGroup :one
INSERT INTO identity_access_groups (id, name, is_builtin, is_active, created_by, updated_by)
VALUES ($1, $2, $3, $4, $5, $6)
RETURNING id, name, is_builtin, is_active, created_at, updated_at, created_by, updated_by;

-- name: UpdateAccessGroup :one
UPDATE identity_access_groups
SET name = $2,
    is_active = $3,
    updated_by = $4,
    updated_at = now()
WHERE id = $1
RETURNING id, name, is_builtin, is_active, created_at, updated_at, created_by, updated_by;

-- name: DeleteGroupPermissions :exec
DELETE FROM identity_group_permissions
WHERE access_group_id = $1;

-- name: InsertGroupPermission :exec
INSERT INTO identity_group_permissions (access_group_id, permission)
VALUES ($1, $2)
ON CONFLICT DO NOTHING;

-- name: ListGroupPermissions :many
SELECT permission
FROM identity_group_permissions
WHERE access_group_id = $1
ORDER BY permission;

-- name: ListPermissionsForUser :many
SELECT DISTINCT gp.permission
FROM identity_group_permissions gp
JOIN identity_user_groups ug ON ug.access_group_id = gp.access_group_id
JOIN identity_access_groups g ON g.id = ug.access_group_id
WHERE ug.user_id = $1 AND g.is_active
ORDER BY gp.permission;

-- name: GetBuiltinAccessGroups :many
SELECT id, name, is_builtin, is_active, created_at, updated_at, created_by, updated_by
FROM identity_access_groups
WHERE is_builtin
ORDER BY name;
