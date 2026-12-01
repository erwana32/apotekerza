-- +goose Up

-- masterdata owns the product master: one definition per sellable item. Stock,
-- cost, and prices are per smallest unit, which lives in
-- masterdata_product_units (next migration). Products carry no company_id in
-- version 1 (ADR-0001, architecture §4); the code is unique across the
-- installation, which equals per company while there is one company.
-- Deactivation is is_sold = false, never a delete.

CREATE TABLE masterdata_products (
    id                     uuid PRIMARY KEY,
    -- SKU. The service trims and uppercases it before writing, so the plain
    -- unique index below makes it case-insensitive on the application path.
    code                   text NOT NULL,
    name                   text NOT NULL,
    manufacturer           text,
    product_type           text NOT NULL,
    drug_class             text,
    requires_prescription  boolean NOT NULL DEFAULT false,
    tracks_batch           boolean NOT NULL DEFAULT true,
    barcode                text,
    -- NULL means not taxable. The rate is not copied here: it comes from the
    -- rule, so changing the rule changes the rate everywhere (docs/modules/masterdata.md).
    tax_rule_id            uuid REFERENCES masterdata_tax_rules (id) ON DELETE RESTRICT,
    reference_cost_amount  numeric(18,2) NOT NULL DEFAULT 0,
    het_amount             numeric(18,2),
    min_stock              numeric(18,4),
    max_stock              numeric(18,4),
    buy_period_days        integer NOT NULL DEFAULT 0,
    active_ingredient      text,
    dosage_form            text,
    category               text,
    rack                   text,
    is_sold                boolean NOT NULL DEFAULT true,
    registration_number    text,
    indication             text,
    notes                  text,
    created_at             timestamptz NOT NULL DEFAULT now(),
    -- Who touched the row, for "Dibuat oleh"/"Diubah oleh". NULL means a system
    -- action or a row older than the columns; the audit log keeps the full
    -- history (ADR-0010).
    created_by             uuid REFERENCES identity_users (id) ON DELETE RESTRICT,
    updated_at             timestamptz NOT NULL DEFAULT now(),
    updated_by             uuid REFERENCES identity_users (id) ON DELETE RESTRICT,

    CONSTRAINT masterdata_products_code_not_blank CHECK (btrim(code) <> ''),
    CONSTRAINT masterdata_products_name_not_blank CHECK (btrim(name) <> ''),
    CONSTRAINT masterdata_products_barcode_not_blank
        CHECK (barcode IS NULL OR btrim(barcode) <> ''),
    CONSTRAINT masterdata_products_product_type_valid
        CHECK (product_type IN ('drug', 'medical_device', 'general_goods')),
    CONSTRAINT masterdata_products_drug_class_valid
        CHECK (drug_class IS NULL OR drug_class IN
            ('otc', 'limited_otc', 'prescription', 'oot', 'psychotropic', 'narcotic', 'precursor')),
    -- A drug has a class; a medical device or general good does not.
    CONSTRAINT masterdata_products_drug_class_by_type
        CHECK ((product_type = 'drug' AND drug_class IS NOT NULL)
            OR (product_type <> 'drug' AND drug_class IS NULL)),
    -- The controlled classes always require a prescription. The service also
    -- forces the flag true; this CHECK makes direct SQL unable to break it.
    -- Needs APJ confirmation.
    CONSTRAINT masterdata_products_requires_prescription_controlled
        CHECK (drug_class IS NULL
            OR drug_class NOT IN ('prescription', 'oot', 'psychotropic', 'narcotic', 'precursor')
            OR requires_prescription),
    CONSTRAINT masterdata_products_reference_cost_amount_non_negative
        CHECK (reference_cost_amount >= 0),
    CONSTRAINT masterdata_products_het_amount_non_negative
        CHECK (het_amount IS NULL OR het_amount >= 0),
    CONSTRAINT masterdata_products_het_amount_product_type
        CHECK (het_amount IS NULL OR product_type IN ('drug', 'medical_device')),
    CONSTRAINT masterdata_products_min_stock_non_negative
        CHECK (min_stock IS NULL OR min_stock >= 0),
    CONSTRAINT masterdata_products_max_stock_non_negative
        CHECK (max_stock IS NULL OR max_stock >= 0),
    CONSTRAINT masterdata_products_stock_range
        CHECK (min_stock IS NULL OR max_stock IS NULL OR max_stock >= min_stock),
    CONSTRAINT masterdata_products_buy_period_days_non_negative
        CHECK (buy_period_days >= 0)
);

-- SKU (case-insensitive on the application path: the service uppercases it).
CREATE UNIQUE INDEX masterdata_products_code_key ON masterdata_products (code);

-- One barcode per product in version 1; many products may have none.
CREATE UNIQUE INDEX masterdata_products_barcode_key
    ON masterdata_products (barcode)
    WHERE barcode IS NOT NULL;

-- The list searches and orders by name, case-insensitively.
CREATE INDEX masterdata_products_name_idx ON masterdata_products (lower(name));

-- The list filters by type and drug class.
CREATE INDEX masterdata_products_product_type_drug_class_idx
    ON masterdata_products (product_type, drug_class);

-- Tax rules are read by product when a rate is needed.
CREATE INDEX masterdata_products_tax_rule_id_idx ON masterdata_products (tax_rule_id);

-- +goose Down

DROP TABLE IF EXISTS masterdata_products;
