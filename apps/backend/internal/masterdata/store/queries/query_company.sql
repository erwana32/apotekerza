-- Queries for the company (the pharmacy). Version 1 reads and updates the
-- seeded default company; a branch (child row) is deferred, so parent_id is not
-- updated here.

-- name: GetCompanyByID :one
SELECT sqlc.embed(c),
       created_by_user.display_name AS created_by_name,
       updated_by_user.display_name AS updated_by_name
FROM masterdata_companies c
LEFT JOIN identity_users created_by_user ON created_by_user.id = c.created_by
LEFT JOIN identity_users updated_by_user ON updated_by_user.id = c.updated_by
WHERE c.id = $1;

-- name: UpdateCompany :one
-- The SIA and the APJ details are optional because a placeholder row created
-- from old data starts empty; the service trims blank values to NULL.
UPDATE masterdata_companies
SET name = $2,
    licence_number = $3,
    pharmacist_in_charge = $4,
    pharmacist_sipa_number = $5,
    pharmacist_stra_number = $6,
    address = $7,
    phone = $8,
    email = $9,
    is_active = $10,
    updated_by = $11,
    updated_at = now()
WHERE id = $1
RETURNING id, parent_id, name, licence_number, pharmacist_in_charge,
          pharmacist_sipa_number, pharmacist_stra_number, address, phone, email,
          is_active, created_at, created_by, updated_at, updated_by;
