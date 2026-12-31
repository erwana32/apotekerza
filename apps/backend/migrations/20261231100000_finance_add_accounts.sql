-- +goose Up

-- The chart of accounts (bagan akun), one per company (decided 2026-12-31).
-- Accounts are editable master records; system_key is how code finds the
-- account it posts to, so renaming or renumbering one does not break posting.
CREATE TABLE account_accounts (
    id           uuid PRIMARY KEY,
    company_id   uuid NOT NULL REFERENCES ms_companies (id) ON DELETE RESTRICT,
    code         text NOT NULL,
    name         text NOT NULL,
    account_type text NOT NULL,
    system_key   text,
    is_active    boolean NOT NULL DEFAULT true,
    created_at   timestamptz NOT NULL DEFAULT now(),
    created_by   uuid REFERENCES id_users (id) ON DELETE RESTRICT,
    updated_at   timestamptz NOT NULL DEFAULT now(),
    updated_by   uuid REFERENCES id_users (id) ON DELETE RESTRICT,
    CONSTRAINT account_accounts_code_format CHECK (code ~ '^[0-9]-[0-9]{4}$'),
    CONSTRAINT account_accounts_name_trimmed CHECK (name = btrim(name)),
    CONSTRAINT account_accounts_name_length CHECK (char_length(name) BETWEEN 1 AND 100),
    CONSTRAINT account_accounts_account_type_allowed
        CHECK (account_type IN ('asset', 'liability', 'equity', 'revenue', 'expense')),
    CONSTRAINT account_accounts_system_key_allowed
        CHECK (system_key IN ('cash', 'inventory', 'accounts_payable', 'vat_output',
                              'sales_revenue', 'cost_of_goods_sold')),
    -- Posting depends on these accounts, so they cannot be switched off.
    CONSTRAINT account_accounts_system_key_active CHECK (system_key IS NULL OR is_active)
);
CREATE UNIQUE INDEX account_accounts_company_id_code_key
    ON account_accounts (company_id, code);
CREATE UNIQUE INDEX account_accounts_company_id_system_key_key
    ON account_accounts (company_id, system_key) WHERE system_key IS NOT NULL;

-- PostgreSQL 17 has no uuidv7(); ids must be version 7. Temporary helper, dropped below.
-- +goose StatementBegin
CREATE FUNCTION account_migration_new_uuid_v7() RETURNS uuid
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

-- The minimal chart for every company that exists. No company-creation operation
-- exists yet; when one does, it must create these in the same transaction.
INSERT INTO account_accounts (id, company_id, code, name, account_type, system_key)
SELECT account_migration_new_uuid_v7(), c.id, a.code, a.name, a.account_type, a.system_key
FROM ms_companies c
CROSS JOIN (VALUES
    ('1-1100', 'Kas', 'asset', 'cash'),
    ('1-1300', 'Persediaan Barang Dagang', 'asset', 'inventory'),
    ('2-1100', 'Hutang Dagang', 'liability', 'accounts_payable'),
    ('2-1200', 'PPN Keluaran', 'liability', 'vat_output'),
    ('4-1000', 'Penjualan', 'revenue', 'sales_revenue'),
    ('5-1000', 'Harga Pokok Penjualan', 'expense', 'cost_of_goods_sold')
) AS a (code, name, account_type, system_key);

DROP FUNCTION account_migration_new_uuid_v7();

-- +goose Down

DROP TABLE IF EXISTS account_accounts;
