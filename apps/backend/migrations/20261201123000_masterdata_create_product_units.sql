-- +goose Up

-- masterdata owns the units of one product: the smallest unit is the row with
-- conversion_factor = 1, and larger units are whole multiples of it (box ->
-- strip -> tablet). Stock, cost, and HET are per smallest unit; each unit has a
-- default selling price. Price tiers (membership, minimum quantity) are deferred
-- and will get their own table referencing this one.
-- Factors strictly increasing is a cross-row rule, so the service enforces it;
-- the database pins the shape (one factor-1 row, whole factors, unique names).

CREATE TABLE masterdata_product_units (
    id                   uuid PRIMARY KEY,
    product_id           uuid NOT NULL REFERENCES masterdata_products (id) ON DELETE RESTRICT,
    unit_name            text NOT NULL,
    conversion_factor    integer NOT NULL,
    selling_price_amount numeric(18,2) NOT NULL DEFAULT 0,
    created_at           timestamptz NOT NULL DEFAULT now(),
    -- Who touched the row, for "Dibuat oleh"/"Diubah oleh". NULL means a system
    -- action or a row older than the columns; the audit log keeps the full
    -- history (ADR-0010).
    created_by           uuid REFERENCES identity_users (id) ON DELETE RESTRICT,
    updated_at           timestamptz NOT NULL DEFAULT now(),
    updated_by           uuid REFERENCES identity_users (id) ON DELETE RESTRICT,
    CONSTRAINT masterdata_product_units_unit_name_not_blank
        CHECK (btrim(unit_name) <> ''),
    CONSTRAINT masterdata_product_units_unit_name_trimmed
        CHECK (unit_name = btrim(unit_name)),
    CONSTRAINT masterdata_product_units_conversion_factor_positive
        CHECK (conversion_factor >= 1),
    CONSTRAINT masterdata_product_units_selling_price_amount_non_negative
        CHECK (selling_price_amount >= 0)
);

-- Unit names are unique per product, case-insensitively.
CREATE UNIQUE INDEX masterdata_product_units_product_id_unit_name_key
    ON masterdata_product_units (product_id, lower(unit_name));

-- Exactly one smallest unit (factor 1) per product.
CREATE UNIQUE INDEX masterdata_product_units_product_id_smallest_key
    ON masterdata_product_units (product_id)
    WHERE conversion_factor = 1;

-- Listing one product's units (also covered by the unique index prefix, kept
-- explicit so the foreign key has its own index).
CREATE INDEX masterdata_product_units_product_id_idx ON masterdata_product_units (product_id);

-- Whether a product already has stock movements decides if its smallest unit is
-- locked (docs/modules/masterdata.md). inventory_stock_movements does not exist
-- until Phase 2, and sqlc reads this schema to generate code, so a plain query
-- here would break `make gen` until then. The function checks for the table at
-- run time and works unchanged once inventory creates it with product_id.
-- +goose StatementBegin
CREATE FUNCTION masterdata_product_has_stock_movements(p_product_id uuid) RETURNS boolean
LANGUAGE plpgsql STABLE AS $$
DECLARE
    has_movements boolean;
BEGIN
    IF to_regclass('public.inventory_stock_movements') IS NULL THEN
        RETURN false;
    END IF;
    EXECUTE 'SELECT EXISTS (SELECT 1 FROM inventory_stock_movements WHERE product_id = $1)'
        INTO has_movements
        USING p_product_id;
    RETURN has_movements;
END;
$$;
-- +goose StatementEnd

-- +goose Down

DROP FUNCTION IF EXISTS masterdata_product_has_stock_movements(uuid);
DROP TABLE IF EXISTS masterdata_product_units;
