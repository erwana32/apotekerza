-- +goose Up

-- masterdata owns contacts (suppliers, including PBF, and customers) and tax
-- rules. Patients and doctors are NOT here: they belong to pharmacy (sensitive
-- data). Contacts carry no company_id in version 1 (ADR-0001, architecture §4):
-- one installation is one pharmacy and contacts are shared.

CREATE TABLE masterdata_contacts (
    id          uuid PRIMARY KEY,
    is_supplier boolean NOT NULL DEFAULT false,
    is_customer boolean NOT NULL DEFAULT false,
    -- PBF (Pedagang Besar Farmasi) is a kind of supplier; a contact may be both
    -- a supplier and a customer.
    is_pbf      boolean NOT NULL DEFAULT false,
    name        text NOT NULL,
    address     text,
    phone       text,
    email       text,
    notes       text,
    is_active   boolean NOT NULL DEFAULT true,
    created_at  timestamptz NOT NULL DEFAULT now(),
    -- Who touched the row, for "Dibuat oleh"/"Diubah oleh". NULL means a system
    -- action or a row older than the columns; the audit log keeps the full
    -- history (ADR-0010).
    created_by  uuid REFERENCES identity_users (id) ON DELETE RESTRICT,
    updated_at  timestamptz NOT NULL DEFAULT now(),
    updated_by  uuid REFERENCES identity_users (id) ON DELETE RESTRICT,
    CONSTRAINT masterdata_contacts_role_present CHECK (is_supplier OR is_customer),
    CONSTRAINT masterdata_contacts_pbf_requires_supplier CHECK (NOT is_pbf OR is_supplier),
    CONSTRAINT masterdata_contacts_name_not_blank CHECK (btrim(name) <> '')
);

-- The contact list searches and orders by name, case-insensitively.
CREATE INDEX masterdata_contacts_name_idx ON masterdata_contacts (lower(name));

CREATE TABLE masterdata_tax_rules (
    id           uuid PRIMARY KEY,
    name         text NOT NULL,
    -- The rate as the user types it (e.g. 11.00 for 11%), so no conversion is
    -- needed in the UI. Which products are taxable is Needs APJ confirmation.
    rate_percent numeric(5,2) NOT NULL,
    is_active    boolean NOT NULL DEFAULT true,
    created_at   timestamptz NOT NULL DEFAULT now(),
    created_by   uuid REFERENCES identity_users (id) ON DELETE RESTRICT,
    updated_at   timestamptz NOT NULL DEFAULT now(),
    updated_by   uuid REFERENCES identity_users (id) ON DELETE RESTRICT,
    CONSTRAINT masterdata_tax_rules_name_not_blank CHECK (btrim(name) <> ''),
    CONSTRAINT masterdata_tax_rules_rate_percent_range
        CHECK (rate_percent >= 0 AND rate_percent <= 100)
);

-- A tax rule name is unique case-insensitively, like the product code.
CREATE UNIQUE INDEX masterdata_tax_rules_name_key ON masterdata_tax_rules (lower(name));

-- +goose Down

DROP TABLE IF EXISTS masterdata_tax_rules;
DROP TABLE IF EXISTS masterdata_contacts;
