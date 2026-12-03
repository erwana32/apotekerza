-- +goose Up

-- Product categories and units become masters (decided 2026-12-03). Products and
-- product units have no company_id in version 1, so copied values belong to the
-- default company. The data copy is part of this reviewed migration.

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

CREATE TABLE ms_product_categories (
    id         uuid PRIMARY KEY,
    company_id uuid NOT NULL REFERENCES ms_companies (id) ON DELETE RESTRICT,
    name       text NOT NULL,
    is_active  boolean NOT NULL DEFAULT true,
    created_at timestamptz NOT NULL DEFAULT now(),
    created_by uuid REFERENCES id_users (id) ON DELETE RESTRICT,
    updated_at timestamptz NOT NULL DEFAULT now(),
    updated_by uuid REFERENCES id_users (id) ON DELETE RESTRICT,
    CONSTRAINT ms_product_categories_name_not_blank CHECK (btrim(name) <> ''),
    CONSTRAINT ms_product_categories_name_trimmed CHECK (name = btrim(name)),
    CONSTRAINT ms_product_categories_name_length CHECK (char_length(name) BETWEEN 1 AND 60)
);
CREATE UNIQUE INDEX ms_product_categories_company_id_lower_name_key
    ON ms_product_categories (company_id, lower(name));

CREATE TABLE ms_units (
    id         uuid PRIMARY KEY,
    company_id uuid NOT NULL REFERENCES ms_companies (id) ON DELETE RESTRICT,
    name       text NOT NULL,
    is_active  boolean NOT NULL DEFAULT true,
    created_at timestamptz NOT NULL DEFAULT now(),
    created_by uuid REFERENCES id_users (id) ON DELETE RESTRICT,
    updated_at timestamptz NOT NULL DEFAULT now(),
    updated_by uuid REFERENCES id_users (id) ON DELETE RESTRICT,
    CONSTRAINT ms_units_name_not_blank CHECK (btrim(name) <> ''),
    CONSTRAINT ms_units_name_trimmed CHECK (name = btrim(name)),
    CONSTRAINT ms_units_name_length CHECK (char_length(name) BETWEEN 1 AND 60)
);
CREATE UNIQUE INDEX ms_units_company_id_lower_name_key ON ms_units (company_id, lower(name));

-- Link table: composite primary key, no surrogate id, no audit columns.
CREATE TABLE ms_products_categories (
    product_id  uuid NOT NULL REFERENCES ms_products (id) ON DELETE RESTRICT,
    category_id uuid NOT NULL REFERENCES ms_product_categories (id) ON DELETE RESTRICT,
    PRIMARY KEY (product_id, category_id)
);
CREATE INDEX ms_products_categories_category_id_idx ON ms_products_categories (category_id);

ALTER TABLE ms_product_units
    ADD COLUMN unit_id uuid REFERENCES ms_units (id) ON DELETE RESTRICT;

-- Approved starter units, one row per company; the unique index keeps this idempotent.
INSERT INTO ms_units (id, company_id, name, is_active)
SELECT ms_migration_new_uuid_v7(), c.id, s.name, true
FROM ms_companies c
CROSS JOIN (VALUES
    ('Ampul'), ('Blister'), ('Botol'), ('Box'), ('Buah'), ('Bungkus'), ('Dus'),
    ('Kaplet'), ('Kapsul'), ('Lembar'), ('Lusin'), ('Pcs'), ('Pot'), ('Renteng'),
    ('Sachet'), ('Strip'), ('Supp'), ('Tablet'), ('Tube'), ('Vial')
) AS s(name)
ON CONFLICT DO NOTHING;

-- Free-text categories: first spelling wins case-insensitively; insert and link in one statement.
WITH first_spelling AS (
    SELECT DISTINCT ON (lower(btrim(p.category))) btrim(p.category) AS name
    FROM ms_products p
    WHERE p.category IS NOT NULL AND btrim(p.category) <> ''
    ORDER BY lower(btrim(p.category)), p.created_at, p.id
), inserted AS (
    INSERT INTO ms_product_categories (id, company_id, name, is_active)
    SELECT ms_migration_new_uuid_v7(), '0193b7a0-0000-7000-8000-000000000002', f.name, true
    FROM first_spelling f
    RETURNING id, name
)
INSERT INTO ms_products_categories (product_id, category_id)
SELECT p.id, i.id
FROM ms_products p
JOIN inserted i ON lower(i.name) = lower(btrim(p.category))
WHERE p.category IS NOT NULL AND btrim(p.category) <> ''
ON CONFLICT DO NOTHING;

-- Unit names outside the starter list (first spelling by created_at, then id).
WITH first_spelling AS (
    SELECT DISTINCT ON (lower(btrim(pu.unit_name))) btrim(pu.unit_name) AS name
    FROM ms_product_units pu
    WHERE btrim(pu.unit_name) <> ''
      AND NOT EXISTS (
          SELECT 1 FROM ms_units u
          WHERE u.company_id = '0193b7a0-0000-7000-8000-000000000002'
            AND lower(u.name) = lower(btrim(pu.unit_name)))
    ORDER BY lower(btrim(pu.unit_name)), pu.created_at, pu.id
)
INSERT INTO ms_units (id, company_id, name, is_active)
SELECT ms_migration_new_uuid_v7(), '0193b7a0-0000-7000-8000-000000000002', f.name, true
FROM first_spelling f
ON CONFLICT DO NOTHING;

UPDATE ms_product_units pu
SET unit_id = u.id
FROM ms_units u
WHERE u.company_id = '0193b7a0-0000-7000-8000-000000000002'
  AND lower(u.name) = lower(btrim(pu.unit_name));

-- Fail loudly rather than leave a row without a unit.
-- +goose StatementBegin
DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM ms_product_units WHERE unit_id IS NULL) THEN
        RAISE EXCEPTION 'ms_product_units.unit_id: unmapped unit name';
    END IF;
END $$;
-- +goose StatementEnd

ALTER TABLE ms_product_units ALTER COLUMN unit_id SET NOT NULL;
ALTER TABLE ms_product_units
    DROP CONSTRAINT ms_product_units_unit_name_not_blank,
    DROP CONSTRAINT ms_product_units_unit_name_trimmed;
DROP INDEX ms_product_units_product_id_unit_name_key;
ALTER TABLE ms_product_units DROP COLUMN unit_name;
CREATE UNIQUE INDEX ms_product_units_product_id_unit_id_key
    ON ms_product_units (product_id, unit_id);

ALTER TABLE ms_products DROP COLUMN category;

INSERT INTO id_group_permissions (access_group_id, permission)
VALUES
    ('0193b7a0-0000-7000-8000-000000000001', 'ms.category.read'),
    ('0193b7a0-0000-7000-8000-000000000001', 'ms.category.write'),
    ('0193b7a0-0000-7000-8000-000000000001', 'ms.unit.read'),
    ('0193b7a0-0000-7000-8000-000000000001', 'ms.unit.write')
ON CONFLICT DO NOTHING;

DROP FUNCTION ms_migration_new_uuid_v7();

-- +goose Down
-- The copy cannot be reversed: the old columns' values are gone.
-- +goose StatementBegin
DO $$
BEGIN
    RAISE EXCEPTION '20261203100000 is irreversible; do not downgrade';
END $$;
-- +goose StatementEnd
