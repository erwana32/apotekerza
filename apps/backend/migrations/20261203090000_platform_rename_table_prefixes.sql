-- +goose Up

-- Table prefixes become short module codes (decided 2026-12-03, docs/conventions/naming.md
-- section 2): identity -> id_, masterdata -> ms_. A table rename keeps its foreign keys,
-- but not the names of constraints, indexes, triggers, and functions, so those are
-- renamed too: every database object name starts with its table name.

ALTER TABLE identity_users             RENAME TO id_users;
ALTER TABLE identity_access_groups     RENAME TO id_access_groups;
ALTER TABLE identity_group_permissions RENAME TO id_group_permissions;
ALTER TABLE identity_user_groups       RENAME TO id_user_groups;
ALTER TABLE identity_sessions          RENAME TO id_sessions;
ALTER TABLE identity_audit_log         RENAME TO id_audit_log;

ALTER TABLE masterdata_companies       RENAME TO ms_companies;
ALTER TABLE masterdata_contacts        RENAME TO ms_contacts;
ALTER TABLE masterdata_tax_rules       RENAME TO ms_tax_rules;
ALTER TABLE masterdata_products        RENAME TO ms_products;
ALTER TABLE masterdata_product_units   RENAME TO ms_product_units;

ALTER FUNCTION identity_audit_log_append_only() RENAME TO id_audit_log_append_only;
ALTER TRIGGER identity_audit_log_no_update_delete ON id_audit_log
    RENAME TO id_audit_log_no_update_delete;

-- The smallest-unit lock reads the stock book by name at run time; the inventory
-- table will be stock_movements (Phase 2), so the function is replaced, not only renamed.
ALTER FUNCTION masterdata_product_has_stock_movements(uuid)
    RENAME TO ms_product_has_stock_movements;
-- +goose StatementBegin
CREATE OR REPLACE FUNCTION ms_product_has_stock_movements(p_product_id uuid) RETURNS boolean
LANGUAGE plpgsql STABLE AS $$
DECLARE
    has_movements boolean;
BEGIN
    IF to_regclass('public.stock_movements') IS NULL THEN
        RETURN false;
    END IF;
    EXECUTE 'SELECT EXISTS (SELECT 1 FROM stock_movements WHERE product_id = $1)'
        INTO has_movements
        USING p_product_id;
    RETURN has_movements;
END;
$$;
-- +goose StatementEnd

-- Constraints (renaming a primary key or unique constraint renames its index too),
-- then the remaining plain indexes.
-- +goose StatementBegin
DO $$
DECLARE
    r record;
    m record;
BEGIN
    FOR m IN
        SELECT * FROM (VALUES
            ('identity_', 'id_',
                ARRAY['id_users', 'id_access_groups', 'id_group_permissions',
                      'id_user_groups', 'id_sessions', 'id_audit_log']),
            ('masterdata_', 'ms_',
                ARRAY['ms_companies', 'ms_contacts', 'ms_tax_rules',
                      'ms_products', 'ms_product_units'])
        ) AS t(old_prefix, new_prefix, tables)
    LOOP
        FOR r IN
            SELECT c.conrelid::regclass::text AS tbl, c.conname
            FROM pg_constraint c
            WHERE c.conrelid::regclass::text = ANY (m.tables)
              AND c.conname LIKE m.old_prefix || '%'
        LOOP
            EXECUTE format('ALTER TABLE %I RENAME CONSTRAINT %I TO %I',
                r.tbl, r.conname, m.new_prefix || substr(r.conname, length(m.old_prefix) + 1));
        END LOOP;
        FOR r IN
            SELECT indexname FROM pg_indexes
            WHERE schemaname = 'public'
              AND tablename = ANY (m.tables)
              AND indexname LIKE m.old_prefix || '%'
        LOOP
            EXECUTE format('ALTER INDEX %I RENAME TO %I',
                r.indexname, m.new_prefix || substr(r.indexname, length(m.old_prefix) + 1));
        END LOOP;
    END LOOP;
END $$;
-- +goose StatementEnd

-- Permission strings follow the same short codes (identity.* -> id.*, masterdata.* -> ms.*),
-- so stored group permissions keep matching x-permission in api/openapi.yaml. This also
-- covers permissions granted to custom groups, not only Administrator.
UPDATE id_group_permissions
SET permission = 'id.' || substr(permission, length('identity.') + 1)
WHERE permission LIKE 'identity.%';
UPDATE id_group_permissions
SET permission = 'ms.' || substr(permission, length('masterdata.') + 1)
WHERE permission LIKE 'masterdata.%';

-- +goose Down

-- Not reversible by design: Phase 2 and later objects are created under the new
-- prefixes, and renaming back would orphan them. Restore from a backup instead.
-- +goose StatementBegin
DO $$
BEGIN
    RAISE EXCEPTION '20261203090000 renames table prefixes; do not downgrade';
END $$;
-- +goose StatementEnd
