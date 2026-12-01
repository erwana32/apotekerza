-- Queries for tax rules. The name is unique case-insensitively and the rate is
-- the percent the user types (11.00 for 11%). No rule is seeded.

-- name: GetTaxRuleByID :one
SELECT sqlc.embed(t),
       created_by_user.display_name AS created_by_name,
       updated_by_user.display_name AS updated_by_name
FROM masterdata_tax_rules t
LEFT JOIN identity_users created_by_user ON created_by_user.id = t.created_by
LEFT JOIN identity_users updated_by_user ON updated_by_user.id = t.updated_by
WHERE t.id = $1;

-- name: ListTaxRules :many
-- No pagination: a tax rule set is small configuration data, and the form needs
-- every rule in one list. Ordered the way the user reads it.
SELECT sqlc.embed(t),
       created_by_user.display_name AS created_by_name,
       updated_by_user.display_name AS updated_by_name
FROM masterdata_tax_rules t
LEFT JOIN identity_users created_by_user ON created_by_user.id = t.created_by
LEFT JOIN identity_users updated_by_user ON updated_by_user.id = t.updated_by
ORDER BY lower(t.name);

-- name: InsertTaxRule :one
INSERT INTO masterdata_tax_rules (id, name, rate_percent, is_active, created_by, updated_by)
VALUES ($1, $2, $3, $4, $5, $6)
RETURNING id, name, rate_percent, is_active, created_at, created_by, updated_at, updated_by;

-- name: UpdateTaxRule :one
UPDATE masterdata_tax_rules
SET name = $2,
    rate_percent = $3,
    is_active = $4,
    updated_by = $5,
    updated_at = now()
WHERE id = $1
RETURNING id, name, rate_percent, is_active, created_at, created_by, updated_at, updated_by;
