-- +goose Up

-- Every x-permission in api/openapi.yaml must be granted to the built-in
-- Administrator group by a migration (backend AGENTS.md). The masterdata slice
-- added eight permissions; without these rows the screens would be locked out
-- even for an Administrator.
INSERT INTO identity_group_permissions (access_group_id, permission)
VALUES
    ('0193b7a0-0000-7000-8000-000000000001', 'masterdata.company.read'),
    ('0193b7a0-0000-7000-8000-000000000001', 'masterdata.company.write'),
    ('0193b7a0-0000-7000-8000-000000000001', 'masterdata.contact.read'),
    ('0193b7a0-0000-7000-8000-000000000001', 'masterdata.contact.write'),
    ('0193b7a0-0000-7000-8000-000000000001', 'masterdata.product.read'),
    ('0193b7a0-0000-7000-8000-000000000001', 'masterdata.product.write'),
    ('0193b7a0-0000-7000-8000-000000000001', 'masterdata.tax.read'),
    ('0193b7a0-0000-7000-8000-000000000001', 'masterdata.tax.write')
ON CONFLICT DO NOTHING;

-- +goose Down

DELETE FROM identity_group_permissions
WHERE access_group_id = '0193b7a0-0000-7000-8000-000000000001'
  AND permission LIKE 'masterdata.%';
