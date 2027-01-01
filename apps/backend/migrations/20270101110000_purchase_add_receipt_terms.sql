-- +goose Up

-- The rest of what a supplier's invoice and its payment say. Decided by the
-- developer on 2027-01-01. Receipts saved earlier keep the empty values.

ALTER TABLE purchase_goods_receipts
    ADD COLUMN order_reference text,
    ADD COLUMN invoice_date    date,
    ADD COLUMN warehouse_id    uuid,
    ADD COLUMN notes           text,
    ADD COLUMN payment_method  text NOT NULL DEFAULT 'credit',
    ADD COLUMN term_days       integer,
    ADD COLUMN due_date        date,
    -- What was typed for the discount of the whole invoice.
    ADD COLUMN discount_type   text NOT NULL DEFAULT 'percent',
    ADD COLUMN discount_value  numeric(18,2) NOT NULL DEFAULT 0,
    ADD COLUMN other_cost_amount numeric(18,2) NOT NULL DEFAULT 0,
    ADD COLUMN cashback_amount   numeric(18,2) NOT NULL DEFAULT 0,
    ADD CONSTRAINT purchase_goods_receipts_warehouse_id_company_id_fkey
        FOREIGN KEY (warehouse_id, company_id)
        REFERENCES ms_warehouses (id, company_id) ON DELETE RESTRICT,
    ADD CONSTRAINT purchase_goods_receipts_order_reference_length
        CHECK (order_reference = btrim(order_reference) AND char_length(order_reference) BETWEEN 1 AND 50),
    ADD CONSTRAINT purchase_goods_receipts_notes_length
        CHECK (notes = btrim(notes) AND char_length(notes) BETWEEN 1 AND 500),
    ADD CONSTRAINT purchase_goods_receipts_payment_method_allowed
        CHECK (payment_method IN ('cash', 'credit')),
    ADD CONSTRAINT purchase_goods_receipts_term_complete
        CHECK ((term_days IS NULL) = (due_date IS NULL)),
    ADD CONSTRAINT purchase_goods_receipts_term_credit_only
        CHECK (term_days IS NULL OR payment_method = 'credit'),
    ADD CONSTRAINT purchase_goods_receipts_term_days_range
        CHECK (term_days BETWEEN 1 AND 365),
    ADD CONSTRAINT purchase_goods_receipts_due_date_matches
        CHECK (due_date = invoice_date + term_days),
    ADD CONSTRAINT purchase_goods_receipts_discount_type_allowed
        CHECK (discount_type IN ('percent', 'amount')),
    ADD CONSTRAINT purchase_goods_receipts_discount_value_range
        CHECK (discount_value >= 0 AND (discount_type <> 'percent' OR discount_value <= 100)),
    ADD CONSTRAINT purchase_goods_receipts_other_cost_amount_non_negative
        CHECK (other_cost_amount >= 0),
    ADD CONSTRAINT purchase_goods_receipts_cashback_amount_non_negative
        CHECK (cashback_amount >= 0);

-- The shares of the invoice-wide amounts. The invoice discount comes before
-- PPN; other costs less cashback come after it. total_amount + other_amount is
-- what the line costs and what is owed for it.
ALTER TABLE purchase_goods_receipt_lines
    ADD COLUMN invoice_discount_amount numeric(18,2) NOT NULL DEFAULT 0,
    ADD COLUMN other_amount            numeric(18,2) NOT NULL DEFAULT 0,
    ADD CONSTRAINT purchase_goods_receipt_lines_invoice_discount_amount_non_negative
        CHECK (invoice_discount_amount >= 0),
    ADD CONSTRAINT purchase_goods_receipt_lines_cost_non_negative
        CHECK (total_amount + other_amount >= 0),
    DROP CONSTRAINT purchase_goods_receipt_lines_total_amount_priced,
    ADD CONSTRAINT purchase_goods_receipt_lines_total_amount_priced
        CHECK (unit_price_amount IS NULL OR total_amount IN (
            round(quantity * unit_price_amount, 2) - discount_amount - invoice_discount_amount,
            round(quantity * unit_price_amount, 2) - discount_amount - invoice_discount_amount + tax_amount));

-- +goose Down

ALTER TABLE purchase_goods_receipt_lines
    DROP CONSTRAINT purchase_goods_receipt_lines_total_amount_priced,
    DROP COLUMN invoice_discount_amount,
    DROP COLUMN other_amount,
    ADD CONSTRAINT purchase_goods_receipt_lines_total_amount_priced
        CHECK (unit_price_amount IS NULL OR total_amount IN (
            round(quantity * unit_price_amount, 2) - discount_amount,
            round(quantity * unit_price_amount, 2) - discount_amount + tax_amount));

ALTER TABLE purchase_goods_receipts
    DROP COLUMN order_reference,
    DROP COLUMN invoice_date,
    DROP COLUMN warehouse_id,
    DROP COLUMN notes,
    DROP COLUMN payment_method,
    DROP COLUMN term_days,
    DROP COLUMN due_date,
    DROP COLUMN discount_type,
    DROP COLUMN discount_value,
    DROP COLUMN other_cost_amount,
    DROP COLUMN cashback_amount;
