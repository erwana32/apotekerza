-- +goose Up

-- Warehouses and racks become masters (decided 2026-12-02, revised 2026-12-03).
-- Products have no company_id in version 1, so copied racks belong to the
-- default company, as with categories and units in 20261203100000.

-- PostgreSQL 17 has no uuidv7(); ids must be version 7. Temporary helper, dropped below.
-- +goose StatementBegin
CREATE FUNCTION ms_migration_new_uuid_v7() RETURNS uuid
LANGUAGE plpgsql VOLATILE AS $$
DECLARE
    b  bytea := decode(repeat('00', 16), 'hex');
    ts bigint := (extract(epoch FROM clock_timestamp()) * 1000)::bigint;
    i  integer;
BEGIN
    FOR i IN 0..5 LOOP
        b := set_byte(b, i, ((ts >> (8 * (5 - i))) & 255)::integer);
    END LOOP;
    FOR i IN 6..15 LOOP
        b := set_byte(b, i, floor(random() * 256)::integer);
    END LOOP;
    b := set_byte(b, 6, (get_byte(b, 6) & 15) | 112);
    b := set_byte(b, 8, (get_byte(b, 8) & 63) | 128);
    RETURN encode(b, 'hex')::uuid;
END;
$$;
-- +goose StatementEnd

CREATE TABLE ms_warehouses (
    id         uuid PRIMARY KEY,
    company_id uuid NOT NULL REFERENCES ms_companies (id) ON DELETE RESTRICT,
    name       text NOT NULL,
    head_name  text,
    is_active  boolean NOT NULL DEFAULT true,
    is_default boolean NOT NULL DEFAULT false,
    created_at timestamptz NOT NULL DEFAULT now(),
    created_by uuid REFERENCES id_users (id) ON DELETE RESTRICT,
    updated_at timestamptz NOT NULL DEFAULT now(),
    updated_by uuid REFERENCES id_users (id) ON DELETE RESTRICT,
    CONSTRAINT ms_warehouses_name_not_blank CHECK (btrim(name) <> ''),
    CONSTRAINT ms_warehouses_name_trimmed CHECK (name = btrim(name)),
    CONSTRAINT ms_warehouses_name_length CHECK (char_length(name) BETWEEN 1 AND 60),
    CONSTRAINT ms_warehouses_head_name_trimmed CHECK (head_name IS NULL OR head_name = btrim(head_name)),
    CONSTRAINT ms_warehouses_head_name_length CHECK (head_name IS NULL OR char_length(head_name) BETWEEN 0 AND 80),
    CONSTRAINT ms_warehouses_default_active CHECK (NOT is_default OR is_active)
);
CREATE UNIQUE INDEX ms_warehouses_company_id_lower_name_key
    ON ms_warehouses (company_id, lower(name));
CREATE UNIQUE INDEX ms_warehouses_company_id_is_default_key
    ON ms_warehouses (company_id) WHERE is_default;

CREATE TABLE ms_racks (
    id         uuid PRIMARY KEY,
    company_id uuid NOT NULL REFERENCES ms_companies (id) ON DELETE RESTRICT,
    name       text NOT NULL,
    is_active  boolean NOT NULL DEFAULT true,
    created_at timestamptz NOT NULL DEFAULT now(),
    created_by uuid REFERENCES id_users (id) ON DELETE RESTRICT,
    updated_at timestamptz NOT NULL DEFAULT now(),
    updated_by uuid REFERENCES id_users (id) ON DELETE RESTRICT,
    CONSTRAINT ms_racks_name_not_blank CHECK (btrim(name) <> ''),
    CONSTRAINT ms_racks_name_trimmed CHECK (name = btrim(name)),
    CONSTRAINT ms_racks_name_length CHECK (char_length(name) BETWEEN 1 AND 60)
);
CREATE UNIQUE INDEX ms_racks_company_id_lower_name_key ON ms_racks (company_id, lower(name));

ALTER TABLE ms_products
    ADD COLUMN rack_id uuid REFERENCES ms_racks (id) ON DELETE RESTRICT;
CREATE INDEX ms_products_rack_id_idx ON ms_products (rack_id);

-- One default warehouse per existing company; the unique index keeps this idempotent.
INSERT INTO ms_warehouses (id, company_id, name, is_default)
SELECT ms_migration_new_uuid_v7(), c.id, 'Gudang Utama', true
FROM ms_companies c
ON CONFLICT DO NOTHING;

-- Free-text racks: first spelling wins case-insensitively, as for categories.
WITH first_spelling AS (
    SELECT DISTINCT ON (lower(btrim(p.rack))) btrim(p.rack) AS name
    FROM ms_products p
    WHERE p.rack IS NOT NULL AND btrim(p.rack) <> ''
    ORDER BY lower(btrim(p.rack)), p.created_at, p.id
), inserted AS (
    INSERT INTO ms_racks (id, company_id, name, is_active)
    SELECT ms_migration_new_uuid_v7(), '0193b7a0-0000-7000-8000-000000000002', f.name, true
    FROM first_spelling f
    RETURNING id, name
)
UPDATE ms_products p
SET rack_id = i.id
FROM inserted i
WHERE lower(btrim(p.rack)) = lower(i.name);

-- Fail loudly rather than leave a named rack unmapped.
-- +goose StatementBegin
DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM ms_products WHERE rack IS NOT NULL AND btrim(rack) <> '' AND rack_id IS NULL) THEN
        RAISE EXCEPTION 'ms_products.rack_id: unmapped rack name';
    END IF;
END $$;
-- +goose StatementEnd

ALTER TABLE ms_products DROP COLUMN rack;

INSERT INTO id_group_permissions (access_group_id, permission)
VALUES
    ('0193b7a0-0000-7000-8000-000000000001', 'ms.warehouse.read'),
    ('0193b7a0-0000-7000-8000-000000000001', 'ms.warehouse.write'),
    ('0193b7a0-0000-7000-8000-000000000001', 'ms.rack.read'),
    ('0193b7a0-0000-7000-8000-000000000001', 'ms.rack.write')
ON CONFLICT DO NOTHING;

DROP FUNCTION ms_migration_new_uuid_v7();

-- +goose Down
-- The copy cannot be reversed: the old column's values are gone.
-- +goose StatementBegin
DO $$
BEGIN
    RAISE EXCEPTION '20261205100000 is irreversible; do not downgrade';
END $$;
-- +goose StatementEnd
