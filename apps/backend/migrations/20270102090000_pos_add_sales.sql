-- +goose Up

-- Sales (penjualan): a header, its lines, its payments, and the invoice number
-- counter. A sale is posted when it is saved and is immutable (ADR-0010). Its
-- stock and journals are found by source_type 'sale'. Decided by the developer
-- on 2027-01-01.

CREATE TABLE pos_sales (
    id                uuid PRIMARY KEY,
    company_id        uuid NOT NULL REFERENCES ms_companies (id) ON DELETE RESTRICT,
    document_number   text NOT NULL,
    status            text NOT NULL DEFAULT 'posted',
    sale_date         date NOT NULL,
    warehouse_id      uuid NOT NULL,
    -- Whether the pharmacy charged PPN at the time of the sale.
    is_pkp            boolean NOT NULL DEFAULT false,
    -- Makes a repeated request return the first sale.
    client_request_id uuid NOT NULL,
    client_created_at timestamptz NOT NULL,
    -- Overwritten by a trigger with the time of the posting transaction.
    created_at        timestamptz NOT NULL DEFAULT now(),
    created_by        uuid REFERENCES id_users (id) ON DELETE RESTRICT,
    CONSTRAINT pos_sales_id_company_id_key UNIQUE (id, company_id),
    CONSTRAINT pos_sales_company_id_document_number_key UNIQUE (company_id, document_number),
    CONSTRAINT pos_sales_company_id_client_request_id_key UNIQUE (company_id, client_request_id),
    CONSTRAINT pos_sales_warehouse_id_company_id_fkey
        FOREIGN KEY (warehouse_id, company_id)
        REFERENCES ms_warehouses (id, company_id) ON DELETE RESTRICT,
    CONSTRAINT pos_sales_document_number_format
        CHECK (document_number ~ '^PJ/[0-9]{4}/[0-9]{2}/[0-9]{5,}$'),
    CONSTRAINT pos_sales_status_allowed CHECK (status = 'posted')
);

CREATE TABLE pos_sale_lines (
    id                uuid PRIMARY KEY,
    company_id        uuid NOT NULL REFERENCES ms_companies (id) ON DELETE RESTRICT,
    sale_id           uuid NOT NULL,
    line_no           integer NOT NULL,
    product_id        uuid NOT NULL REFERENCES ms_products (id) ON DELETE RESTRICT,
    unit_id           uuid NOT NULL REFERENCES ms_units (id) ON DELETE RESTRICT,
    -- Copied at sale time, like the price and the tax rate.
    conversion_factor integer NOT NULL,
    quantity          numeric(18,4) NOT NULL,
    base_quantity     numeric(18,4) NOT NULL,
    unit_price_amount numeric(18,2) NOT NULL,
    tax_rule_id       uuid REFERENCES ms_tax_rules (id) ON DELETE RESTRICT,
    tax_rate_percent  numeric(5,2) NOT NULL DEFAULT 0,
    -- Without PPN, the PPN, and what is paid.
    subtotal_amount   numeric(18,2) NOT NULL,
    tax_amount        numeric(18,2) NOT NULL DEFAULT 0,
    total_amount      numeric(18,2) NOT NULL,
    CONSTRAINT pos_sale_lines_sale_id_line_no_key UNIQUE (sale_id, line_no),
    CONSTRAINT pos_sale_lines_sale_id_company_id_fkey
        FOREIGN KEY (sale_id, company_id)
        REFERENCES pos_sales (id, company_id) ON DELETE RESTRICT,
    CONSTRAINT pos_sale_lines_line_no_positive CHECK (line_no > 0),
    CONSTRAINT pos_sale_lines_conversion_factor_positive CHECK (conversion_factor >= 1),
    CONSTRAINT pos_sale_lines_quantity_positive CHECK (quantity > 0),
    CONSTRAINT pos_sale_lines_base_quantity_converted
        CHECK (base_quantity = quantity * conversion_factor),
    CONSTRAINT pos_sale_lines_tax_rate_percent_needs_rule
        CHECK (tax_rate_percent >= 0 AND (tax_rule_id IS NOT NULL OR tax_rate_percent = 0)),
    CONSTRAINT pos_sale_lines_tax_amount_needs_rate
        CHECK (tax_amount >= 0 AND (tax_rate_percent > 0 OR tax_amount = 0)),
    CONSTRAINT pos_sale_lines_subtotal_amount_non_negative CHECK (subtotal_amount >= 0),
    -- Also means the price is above zero, as the quantity is.
    CONSTRAINT pos_sale_lines_total_amount_priced
        CHECK (total_amount > 0 AND total_amount = round(quantity * unit_price_amount, 2)),
    CONSTRAINT pos_sale_lines_total_amount_split CHECK (total_amount = subtotal_amount + tax_amount)
);

CREATE TABLE pos_sale_payments (
    id              uuid PRIMARY KEY,
    company_id      uuid NOT NULL REFERENCES ms_companies (id) ON DELETE RESTRICT,
    sale_id         uuid NOT NULL,
    line_no         integer NOT NULL,
    method          text NOT NULL,
    -- What pays the sale, and the money handed over. The difference is the change.
    amount          numeric(18,2) NOT NULL,
    tendered_amount numeric(18,2) NOT NULL,
    CONSTRAINT pos_sale_payments_sale_id_line_no_key UNIQUE (sale_id, line_no),
    CONSTRAINT pos_sale_payments_sale_id_company_id_fkey
        FOREIGN KEY (sale_id, company_id)
        REFERENCES pos_sales (id, company_id) ON DELETE RESTRICT,
    CONSTRAINT pos_sale_payments_line_no_positive CHECK (line_no > 0),
    CONSTRAINT pos_sale_payments_method_allowed CHECK (method = 'cash'),
    CONSTRAINT pos_sale_payments_amount_positive CHECK (amount > 0),
    CONSTRAINT pos_sale_payments_tendered_amount_covers CHECK (tendered_amount >= amount)
);

-- One counter per company and month, so invoice numbers have no gaps.
CREATE TABLE pos_sale_sequences (
    company_id  uuid NOT NULL REFERENCES ms_companies (id) ON DELETE RESTRICT,
    period      date NOT NULL,
    last_number integer NOT NULL,
    PRIMARY KEY (company_id, period),
    CONSTRAINT pos_sale_sequences_period_first_day CHECK (extract(day FROM period) = 1),
    CONSTRAINT pos_sale_sequences_last_number_positive CHECK (last_number > 0)
);

-- +goose StatementBegin
CREATE FUNCTION pos_sales_append_only() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
    RAISE EXCEPTION '% is append-only: % is not allowed', TG_TABLE_NAME, TG_OP
        USING ERRCODE = 'restrict_violation';
END;
$$;
-- +goose StatementEnd

CREATE TRIGGER pos_sales_no_update_delete
    BEFORE UPDATE OR DELETE ON pos_sales
    FOR EACH ROW EXECUTE FUNCTION pos_sales_append_only();
CREATE TRIGGER pos_sales_no_truncate
    BEFORE TRUNCATE ON pos_sales
    FOR EACH STATEMENT EXECUTE FUNCTION pos_sales_append_only();
CREATE TRIGGER pos_sale_lines_no_update_delete
    BEFORE UPDATE OR DELETE ON pos_sale_lines
    FOR EACH ROW EXECUTE FUNCTION pos_sales_append_only();
CREATE TRIGGER pos_sale_lines_no_truncate
    BEFORE TRUNCATE ON pos_sale_lines
    FOR EACH STATEMENT EXECUTE FUNCTION pos_sales_append_only();
CREATE TRIGGER pos_sale_payments_no_update_delete
    BEFORE UPDATE OR DELETE ON pos_sale_payments
    FOR EACH ROW EXECUTE FUNCTION pos_sales_append_only();
CREATE TRIGGER pos_sale_payments_no_truncate
    BEFORE TRUNCATE ON pos_sale_payments
    FOR EACH STATEMENT EXECUTE FUNCTION pos_sales_append_only();

-- +goose StatementBegin
CREATE FUNCTION pos_sales_set_created_at() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
    NEW.created_at := transaction_timestamp();
    RETURN NEW;
END;
$$;
-- +goose StatementEnd

CREATE TRIGGER pos_sales_set_created_at
    BEFORE INSERT ON pos_sales
    FOR EACH ROW EXECUTE FUNCTION pos_sales_set_created_at();

-- Lines and payments belong to the transaction that posted their sale.
-- +goose StatementBegin
CREATE FUNCTION pos_sale_lines_same_transaction() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE
    sale_created_at timestamptz;
BEGIN
    SELECT created_at INTO sale_created_at FROM pos_sales WHERE id = NEW.sale_id;
    -- A missing sale is left to the foreign key.
    IF FOUND AND sale_created_at <> transaction_timestamp() THEN
        RAISE EXCEPTION 'sale % is already posted: rows cannot be added to %', NEW.sale_id, TG_TABLE_NAME
            USING ERRCODE = 'restrict_violation',
                  CONSTRAINT = TG_NAME;
    END IF;
    RETURN NEW;
END;
$$;
-- +goose StatementEnd

CREATE TRIGGER pos_sale_lines_same_transaction
    BEFORE INSERT ON pos_sale_lines
    FOR EACH ROW EXECUTE FUNCTION pos_sale_lines_same_transaction();
CREATE TRIGGER pos_sale_payments_same_transaction
    BEFORE INSERT ON pos_sale_payments
    FOR EACH ROW EXECUTE FUNCTION pos_sale_lines_same_transaction();

-- +goose Down

DROP TABLE IF EXISTS pos_sale_sequences;
DROP TABLE IF EXISTS pos_sale_payments;
DROP TABLE IF EXISTS pos_sale_lines;
DROP TABLE IF EXISTS pos_sales;
DROP FUNCTION IF EXISTS pos_sale_lines_same_transaction();
DROP FUNCTION IF EXISTS pos_sales_set_created_at();
DROP FUNCTION IF EXISTS pos_sales_append_only();
