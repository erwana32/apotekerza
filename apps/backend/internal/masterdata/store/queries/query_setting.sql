-- Queries for settings (ADR-0011): one row per saved value of a company.

-- name: ListSettings :many
-- The saved values of one group for one company, the 'all' rows and those of one
-- platform. The caller resolves which wins.
SELECT sqlc.embed(s),
       updated_by_user.display_name AS updated_by_name
FROM ms_settings s
LEFT JOIN id_users updated_by_user ON updated_by_user.id = s.updated_by
WHERE s.company_id = sqlc.arg('company_id')
  AND s.setting_group = sqlc.arg('setting_group')
  AND s.platform IN ('all', sqlc.arg('platform')::text)
ORDER BY s.setting_name, s.platform;

-- name: UpsertSetting :one
-- The first save creates the row; later saves keep its id and creator.
INSERT INTO ms_settings (id, company_id, setting_group, setting_name, setting_value, setting_value_type, platform, created_by, updated_by)
VALUES (sqlc.arg('id'), sqlc.arg('company_id'), sqlc.arg('setting_group'), sqlc.arg('setting_name'),
        sqlc.arg('setting_value'), sqlc.arg('setting_value_type'), sqlc.arg('platform'), sqlc.narg('actor_id'), sqlc.narg('actor_id'))
ON CONFLICT (company_id, setting_group, setting_name, platform) DO UPDATE
SET setting_value = excluded.setting_value,
    setting_value_type = excluded.setting_value_type,
    updated_by = excluded.updated_by,
    updated_at = now()
RETURNING id, company_id, setting_group, setting_name, setting_value, setting_value_type, platform, created_at, created_by, updated_at, updated_by;

-- name: DeleteSetting :execrows
-- Back to "not set", so the default applies again.
DELETE FROM ms_settings
WHERE company_id = $1 AND setting_group = $2 AND setting_name = $3 AND platform = $4;
