-- The permissions of "Pengaturan > Umum" go to Administrator (ADR-0011).

-- +goose Up
INSERT INTO id_group_permissions (access_group_id, permission)
VALUES
    ('0193b7a0-0000-7000-8000-000000000001', 'ms.setting.read'),
    ('0193b7a0-0000-7000-8000-000000000001', 'ms.setting.write')
ON CONFLICT DO NOTHING;

-- +goose Down
DELETE FROM id_group_permissions WHERE permission IN ('ms.setting.read', 'ms.setting.write');
