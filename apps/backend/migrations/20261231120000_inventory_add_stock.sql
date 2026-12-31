-- +goose Up

-- The stock book (buku stok): batches and their movements, append-only
-- (ADR-0004, ADR-0005). Decided by the developer on 2026-12-31.

-- Lets a movement reference a warehouse together with its company.
ALTER TABLE ms_warehouses
    ADD CONSTRAINT ms_warehouses_id_company_id_key UNIQUE (id, company_id);

-- One row per receipt line. A product without batch tracking gets an implicit
-- batch: no number and no expiry date.
CREATE TABLE stock_batches (
    id              uuid PRIMARY KEY,
    company_id      uuid NOT NULL REFERENCES ms_companies (id) ON DELETE RESTRICT,
    product_id      uuid NOT NULL REFERENCES ms_products (id) ON DELETE RESTRICT,
    batch_number    text,
    expiry_date     date,
    batch_unit_cost numeric(18,6) NOT NULL,
    created_at      timestamptz NOT NULL DEFAULT now(),
    created_by      uuid REFERENCES id_users (id) ON DELETE RESTRICT,
    CONSTRAINT stock_batches_id_company_id_product_id_key UNIQUE (id, company_id, product_id),
    CONSTRAINT stock_batches_batch_number_complete
        CHECK ((batch_number IS NULL) = (expiry_date IS NULL)),
    CONSTRAINT stock_batches_batch_number_trimmed CHECK (batch_number = btrim(batch_number)),
    CONSTRAINT stock_batches_batch_number_length
        CHECK (char_length(batch_number) BETWEEN 1 AND 50),
    CONSTRAINT stock_batches_batch_unit_cost_non_negative CHECK (batch_unit_cost >= 0)
);
CREATE INDEX stock_batches_company_id_product_id_expiry_date_idx
    ON stock_batches (company_id, product_id, expiry_date);

-- product_id is read by ms_product_has_stock_movements: keep the column name.
CREATE TABLE stock_movements (
    id              uuid PRIMARY KEY,
    company_id      uuid NOT NULL REFERENCES ms_companies (id) ON DELETE RESTRICT,
    warehouse_id    uuid NOT NULL,
    product_id      uuid NOT NULL,
    batch_id        uuid NOT NULL,
    quantity        numeric(18,4) NOT NULL,
    batch_unit_cost numeric(18,6) NOT NULL,
    value_amount    numeric(18,2) NOT NULL,
    reason          text NOT NULL,
    movement_date   date NOT NULL,
    source_type     text NOT NULL,
    source_id       uuid NOT NULL,
    created_at      timestamptz NOT NULL DEFAULT now(),
    created_by      uuid REFERENCES id_users (id) ON DELETE RESTRICT,
    CONSTRAINT stock_movements_warehouse_id_company_id_fkey
        FOREIGN KEY (warehouse_id, company_id)
        REFERENCES ms_warehouses (id, company_id) ON DELETE RESTRICT,
    CONSTRAINT stock_movements_batch_id_company_id_product_id_fkey
        FOREIGN KEY (batch_id, company_id, product_id)
        REFERENCES stock_batches (id, company_id, product_id) ON DELETE RESTRICT,
    CONSTRAINT stock_movements_reason_allowed CHECK (reason IN ('receipt', 'issue')),
    -- A receipt adds stock and an issue takes it, so a quantity is never zero.
    CONSTRAINT stock_movements_quantity_direction
        CHECK ((reason = 'receipt' AND quantity > 0) OR (reason = 'issue' AND quantity < 0)),
    CONSTRAINT stock_movements_value_amount_direction
        CHECK (value_amount = 0 OR sign(value_amount) = sign(quantity)),
    CONSTRAINT stock_movements_batch_unit_cost_non_negative CHECK (batch_unit_cost >= 0),
    CONSTRAINT stock_movements_source_type_format CHECK (source_type ~ '^[a-z_]+$')
);
CREATE INDEX stock_movements_batch_id_warehouse_id_idx
    ON stock_movements (batch_id, warehouse_id);
CREATE INDEX stock_movements_product_id_company_id_idx
    ON stock_movements (product_id, company_id);
CREATE INDEX stock_movements_source_type_source_id_idx
    ON stock_movements (source_type, source_id);

-- +goose StatementBegin
CREATE FUNCTION stock_movements_append_only() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
    RAISE EXCEPTION '% is append-only: % is not allowed', TG_TABLE_NAME, TG_OP
        USING ERRCODE = 'restrict_violation';
END;
$$;
-- +goose StatementEnd

CREATE TRIGGER stock_batches_no_update_delete
    BEFORE UPDATE OR DELETE ON stock_batches
    FOR EACH ROW EXECUTE FUNCTION stock_movements_append_only();
CREATE TRIGGER stock_batches_no_truncate
    BEFORE TRUNCATE ON stock_batches
    FOR EACH STATEMENT EXECUTE FUNCTION stock_movements_append_only();
CREATE TRIGGER stock_movements_no_update_delete
    BEFORE UPDATE OR DELETE ON stock_movements
    FOR EACH ROW EXECUTE FUNCTION stock_movements_append_only();
CREATE TRIGGER stock_movements_no_truncate
    BEFORE TRUNCATE ON stock_movements
    FOR EACH STATEMENT EXECUTE FUNCTION stock_movements_append_only();

-- A safety net for code that writes the table directly: a batch never holds less
-- than nothing in a warehouse. It does not see uncommitted rows of other
-- transactions, so it cannot replace the row locks that stop two sales from
-- overselling.
-- +goose StatementBegin
CREATE FUNCTION stock_movements_not_negative() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE
    total_quantity numeric;
    total_value    numeric;
BEGIN
    SELECT coalesce(sum(quantity), 0), coalesce(sum(value_amount), 0)
    INTO total_quantity, total_value
    FROM stock_movements
    WHERE batch_id = NEW.batch_id AND warehouse_id = NEW.warehouse_id;
    IF total_quantity < 0 OR total_value < 0 THEN
        RAISE EXCEPTION 'batch % would be negative: quantity %, value %',
            NEW.batch_id, total_quantity, total_value
            USING ERRCODE = 'check_violation',
                  CONSTRAINT = 'stock_movements_not_negative';
    END IF;
    RETURN NULL;
END;
$$;
-- +goose StatementEnd

CREATE CONSTRAINT TRIGGER stock_movements_not_negative
    AFTER INSERT ON stock_movements
    DEFERRABLE INITIALLY DEFERRED
    FOR EACH ROW EXECUTE FUNCTION stock_movements_not_negative();

-- +goose Down

DROP TABLE IF EXISTS stock_movements;
DROP TABLE IF EXISTS stock_batches;
DROP FUNCTION IF EXISTS stock_movements_not_negative();
DROP FUNCTION IF EXISTS stock_movements_append_only();
ALTER TABLE ms_warehouses DROP CONSTRAINT ms_warehouses_id_company_id_key;
