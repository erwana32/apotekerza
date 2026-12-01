-- +goose Up

-- masterdata owns the company (the pharmacy). One row is seeded with the fixed
-- DefaultCompanyID (internal/platform/ids) so identity and cmd/createadmin have a
-- company to point at; a branch (cabang) is a child row (parent_id), as in Odoo
-- (ADR-0001). The seed holds invented placeholders only: the real name, licence
-- number (SIA), and APJ are entered later through the company screen.

CREATE TABLE masterdata_companies (
    id                    uuid PRIMARY KEY,
    parent_id             uuid REFERENCES masterdata_companies (id) ON DELETE RESTRICT,
    name                  text NOT NULL,
    -- Licence number (SIA) and the APJ are nullable because a row created for an
    -- old random company_id (see the backfill below) has neither; real values are
    -- entered through the company screen.
    licence_number        text,
    pharmacist_in_charge  text,
    -- The APJ's own licences. Version 1 has one APJ per pharmacy, so they live on
    -- the company row; validity dates come later. Which documents must print them
    -- is Needs APJ confirmation, so there is no rule here (docs/modules/masterdata.md).
    pharmacist_sipa_number text,
    pharmacist_stra_number text,
    address               text,
    phone                 text,
    email                 text,
    is_active             boolean NOT NULL DEFAULT true,
    created_at            timestamptz NOT NULL DEFAULT now(),
    -- Who touched the row, for "Dibuat oleh"/"Diubah oleh" in lists and detail
    -- screens. NULL means a system action, the seed, or a row older than these
    -- columns. The audit log stays the full history; these two are the latest
    -- actor only (ADR-0010).
    created_by            uuid REFERENCES identity_users (id) ON DELETE RESTRICT,
    updated_at            timestamptz NOT NULL DEFAULT now(),
    updated_by            uuid REFERENCES identity_users (id) ON DELETE RESTRICT,
    CONSTRAINT masterdata_companies_name_not_blank CHECK (btrim(name) <> ''),
    CONSTRAINT masterdata_companies_licence_number_not_blank
        CHECK (licence_number IS NULL OR btrim(licence_number) <> ''),
    CONSTRAINT masterdata_companies_pharmacist_in_charge_not_blank
        CHECK (pharmacist_in_charge IS NULL OR btrim(pharmacist_in_charge) <> ''),
    CONSTRAINT masterdata_companies_pharmacist_sipa_number_not_blank
        CHECK (pharmacist_sipa_number IS NULL OR btrim(pharmacist_sipa_number) <> ''),
    CONSTRAINT masterdata_companies_pharmacist_stra_number_not_blank
        CHECK (pharmacist_stra_number IS NULL OR btrim(pharmacist_stra_number) <> ''),
    CONSTRAINT masterdata_companies_parent_not_self CHECK (parent_id IS NULL OR parent_id <> id)
);

-- The branch tree reads children of one company.
CREATE INDEX masterdata_companies_parent_id_idx ON masterdata_companies (parent_id);

-- A licence identifies one pharmacy; two companies may not claim the same SIA.
CREATE UNIQUE INDEX masterdata_companies_licence_number_key
    ON masterdata_companies (licence_number)
    WHERE licence_number IS NOT NULL;

-- (1) Seed the first pharmacy. The id literal must match
-- internal/platform/ids.DefaultCompanyID; an integration test asserts it does.
-- The name, SIA, APJ name, SIPA, and STRA are invented placeholders, never real data.
INSERT INTO masterdata_companies
    (id, name, licence_number, pharmacist_in_charge, pharmacist_sipa_number, pharmacist_stra_number)
VALUES ('0193b7a0-0000-7000-8000-000000000002',
        'Apotek Erza',
        'SIA-0000/CONTOH/2026',
        'apt. Contoh Nama, S.Farm.',
        'SIPA-CONTOH-0001',
        'STRA-CONTOH-0001');

-- (2) Environments set up before this module used random company ids
-- (source/learn.md told people to run uuidgen). Give each one a placeholder row
-- so the foreign keys below can be added without touching history. The audit log
-- is append-only: its rows are never updated to fit the default.
INSERT INTO masterdata_companies (id, name)
SELECT old.company_id, 'Apotek (data lama)'
FROM (
    SELECT company_id FROM identity_users
    UNION
    SELECT company_id FROM identity_audit_log
) AS old
WHERE NOT EXISTS (SELECT 1 FROM masterdata_companies c WHERE c.id = old.company_id);

-- (3) Only now, with every existing company_id backed by a row, add the foreign
-- keys from the tables created by the identity migration.
ALTER TABLE identity_users
    ADD CONSTRAINT identity_users_company_id_fkey
    FOREIGN KEY (company_id) REFERENCES masterdata_companies (id) ON DELETE RESTRICT;

ALTER TABLE identity_audit_log
    ADD CONSTRAINT identity_audit_log_company_id_fkey
    FOREIGN KEY (company_id) REFERENCES masterdata_companies (id) ON DELETE RESTRICT;

-- +goose Down

ALTER TABLE identity_audit_log DROP CONSTRAINT IF EXISTS identity_audit_log_company_id_fkey;
ALTER TABLE identity_users DROP CONSTRAINT IF EXISTS identity_users_company_id_fkey;
DROP TABLE IF EXISTS masterdata_companies;
