-- +goose Up

-- Goods receipts (penerimaan barang): a header and its lines. A receipt is
-- posted when it is saved and is immutable; cancelling comes later as a
-- reversing document (ADR-0010). Decided by the developer on 2027-01-01.

CREATE TABLE purchase_goods_receipts (
    id                 uuid PRIMARY KEY,
    company_id         uuid NOT NULL REFERENCES ms_companies (id) ON DELETE RESTRICT,
    document_number    text NOT NULL,
    status             text NOT NULL DEFAULT 'posted',
    receipt_date       date NOT NULL,
    supplier_id        uuid NOT NULL REFERENCES ms_contacts (id) ON DELETE RESTRICT,
    -- The supplier's delivery note or invoice number.
    supplier_reference text,
    -- Makes a repeated request return the first receipt.
    client_request_id  uuid NOT NULL,
    -- Overwritten by a trigger with the time of the posting transaction.
    created_at         timestamptz NOT NULL DEFAULT now(),
    created_by         uuid REFERENCES id_users (id) ON DELETE RESTRICT,
    CONSTRAINT purchase_goods_receipts_id_company_id_key UNIQUE (id, company_id),
    CONSTRAINT purchase_goods_receipts_company_id_document_number_key
        UNIQUE (company_id, document_number),
    CONSTRAINT purchase_goods_receipts_company_id_client_request_id_key
        UNIQUE (company_id, client_request_id),
    CONSTRAINT purchase_goods_receipts_document_number_format
        CHECK (document_number ~ '^PB/[0-9]{4}/[0-9]{2}/[0-9]{5,}$'),
    CONSTRAINT purchase_goods_receipts_status_allowed CHECK (status = 'posted'),
    CONSTRAINT purchase_goods_receipts_supplier_reference_trimmed
        CHECK (supplier_reference = btrim(supplier_reference)),
    CONSTRAINT purchase_goods_receipts_supplier_reference_length
        CHECK (char_length(supplier_reference) BETWEEN 1 AND 50)
);
CREATE INDEX purchase_goods_receipts_supplier_id_idx
    ON purchase_goods_receipts (supplier_id);

-- The batch number and expiry date of a line are those of its batch.
CREATE TABLE purchase_goods_receipt_lines (
    id                uuid PRIMARY KEY,
    company_id        uuid NOT NULL REFERENCES ms_companies (id) ON DELETE RESTRICT,
    goods_receipt_id  uuid NOT NULL,
    line_no           integer NOT NULL,
    product_id        uuid NOT NULL REFERENCES ms_products (id) ON DELETE RESTRICT,
    unit_id           uuid NOT NULL REFERENCES ms_units (id) ON DELETE RESTRICT,
    -- Copied at receipt time: later changes to the product's units do not apply.
    conversion_factor integer NOT NULL,
    quantity          numeric(18,4) NOT NULL,
    base_quantity     numeric(18,4) NOT NULL,
    total_amount      numeric(18,2) NOT NULL,
    batch_id          uuid NOT NULL,
    CONSTRAINT purchase_goods_receipt_lines_goods_receipt_id_line_no_key
        UNIQUE (goods_receipt_id, line_no),
    CONSTRAINT purchase_goods_receipt_lines_batch_id_key UNIQUE (batch_id),
    CONSTRAINT purchase_goods_receipt_lines_goods_receipt_id_company_id_fkey
        FOREIGN KEY (goods_receipt_id, company_id)
        REFERENCES purchase_goods_receipts (id, company_id) ON DELETE RESTRICT,
    CONSTRAINT purchase_goods_receipt_lines_batch_id_fkey
        FOREIGN KEY (batch_id, company_id, product_id)
        REFERENCES stock_batches (id, company_id, product_id) ON DELETE RESTRICT,
    CONSTRAINT purchase_goods_receipt_lines_line_no_positive CHECK (line_no > 0),
    CONSTRAINT purchase_goods_receipt_lines_conversion_factor_positive
        CHECK (conversion_factor >= 1),
    CONSTRAINT purchase_goods_receipt_lines_quantity_positive CHECK (quantity > 0),
    CONSTRAINT purchase_goods_receipt_lines_base_quantity_converted
        CHECK (base_quantity = quantity * conversion_factor),
    CONSTRAINT purchase_goods_receipt_lines_total_amount_non_negative CHECK (total_amount >= 0)
);

-- One counter per company and month, so receipt numbers have no gaps.
CREATE TABLE purchase_goods_receipt_sequences (
    company_id  uuid NOT NULL REFERENCES ms_companies (id) ON DELETE RESTRICT,
    period      date NOT NULL,
    last_number integer NOT NULL,
    PRIMARY KEY (company_id, period),
    CONSTRAINT purchase_goods_receipt_sequences_period_first_day
        CHECK (extract(day FROM period) = 1),
    CONSTRAINT purchase_goods_receipt_sequences_last_number_positive CHECK (last_number > 0)
);

-- +goose StatementBegin
CREATE FUNCTION purchase_goods_receipts_append_only() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
    RAISE EXCEPTION '% is append-only: % is not allowed', TG_TABLE_NAME, TG_OP
        USING ERRCODE = 'restrict_violation';
END;
$$;
-- +goose StatementEnd

CREATE TRIGGER purchase_goods_receipts_no_update_delete
    BEFORE UPDATE OR DELETE ON purchase_goods_receipts
    FOR EACH ROW EXECUTE FUNCTION purchase_goods_receipts_append_only();
CREATE TRIGGER purchase_goods_receipts_no_truncate
    BEFORE TRUNCATE ON purchase_goods_receipts
    FOR EACH STATEMENT EXECUTE FUNCTION purchase_goods_receipts_append_only();
CREATE TRIGGER purchase_goods_receipt_lines_no_update_delete
    BEFORE UPDATE OR DELETE ON purchase_goods_receipt_lines
    FOR EACH ROW EXECUTE FUNCTION purchase_goods_receipts_append_only();
CREATE TRIGGER purchase_goods_receipt_lines_no_truncate
    BEFORE TRUNCATE ON purchase_goods_receipt_lines
    FOR EACH STATEMENT EXECUTE FUNCTION purchase_goods_receipts_append_only();

-- +goose StatementBegin
CREATE FUNCTION purchase_goods_receipts_set_created_at() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
    NEW.created_at := transaction_timestamp();
    RETURN NEW;
END;
$$;
-- +goose StatementEnd

CREATE TRIGGER purchase_goods_receipts_set_created_at
    BEFORE INSERT ON purchase_goods_receipts
    FOR EACH ROW EXECUTE FUNCTION purchase_goods_receipts_set_created_at();

-- A line belongs to the transaction that posted its receipt.
-- +goose StatementBegin
CREATE FUNCTION purchase_goods_receipt_lines_same_transaction() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE
    receipt_created_at timestamptz;
BEGIN
    SELECT created_at INTO receipt_created_at
    FROM purchase_goods_receipts WHERE id = NEW.goods_receipt_id;
    -- A missing receipt is left to the foreign key.
    IF FOUND AND receipt_created_at <> transaction_timestamp() THEN
        RAISE EXCEPTION 'goods receipt % is already posted: lines cannot be added', NEW.goods_receipt_id
            USING ERRCODE = 'restrict_violation',
                  CONSTRAINT = 'purchase_goods_receipt_lines_same_transaction';
    END IF;
    RETURN NEW;
END;
$$;
-- +goose StatementEnd

CREATE TRIGGER purchase_goods_receipt_lines_same_transaction
    BEFORE INSERT ON purchase_goods_receipt_lines
    FOR EACH ROW EXECUTE FUNCTION purchase_goods_receipt_lines_same_transaction();

-- +goose Down

DROP TABLE IF EXISTS purchase_goods_receipt_sequences;
DROP TABLE IF EXISTS purchase_goods_receipt_lines;
DROP TABLE IF EXISTS purchase_goods_receipts;
DROP FUNCTION IF EXISTS purchase_goods_receipt_lines_same_transaction();
DROP FUNCTION IF EXISTS purchase_goods_receipts_set_created_at();
DROP FUNCTION IF EXISTS purchase_goods_receipts_append_only();
