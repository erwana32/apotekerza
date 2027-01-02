-- The permission to sell goes to Administrator (ADR-0007).

-- +goose Up
INSERT INTO id_group_permissions (access_group_id, permission)
VALUES ('0193b7a0-0000-7000-8000-000000000001', 'pos.sale.create')
ON CONFLICT DO NOTHING;

-- +goose Down
DELETE FROM id_group_permissions WHERE permission = 'pos.sale.create';
