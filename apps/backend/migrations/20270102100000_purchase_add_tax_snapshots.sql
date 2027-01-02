-- +goose Up

-- What a goods receipt did about PPN (ADR-0012). Every receipt so far added it
-- to the stock cost, which the defaults say. Adding columns does not fire the
-- append-only triggers, and no row is updated.

ALTER TABLE purchase_goods_receipts
    ADD COLUMN input_tax_treatment text NOT NULL DEFAULT 'capitalised',
    ADD COLUMN supplier_tax_invoice_number text,
    ADD COLUMN supplier_tax_invoice_date date,
    ADD CONSTRAINT purchase_goods_receipts_input_tax_treatment_allowed
        CHECK (input_tax_treatment IN ('capitalised', 'credited')),
    ADD CONSTRAINT purchase_goods_receipts_supplier_tax_invoice_number_length
        CHECK (supplier_tax_invoice_number = btrim(supplier_tax_invoice_number)
            AND char_length(supplier_tax_invoice_number) BETWEEN 1 AND 30),
    ADD CONSTRAINT purchase_goods_receipts_supplier_tax_invoice_date_complete
        CHECK ((supplier_tax_invoice_number IS NULL) = (supplier_tax_invoice_date IS NULL)),
    -- PPN is claimed only against a tax invoice.
    ADD CONSTRAINT purchase_goods_receipts_input_tax_treatment_has_invoice
        CHECK (input_tax_treatment = 'capitalised' OR supplier_tax_invoice_number IS NOT NULL);

ALTER TABLE purchase_goods_receipt_lines
    -- The PPN claimed back; 0 while it is part of the cost.
    ADD COLUMN input_tax_amount numeric(18,2) NOT NULL DEFAULT 0,
    ADD CONSTRAINT purchase_goods_receipt_lines_input_tax_amount_range
        CHECK (input_tax_amount >= 0 AND input_tax_amount <= tax_amount);

-- Computed by the database, so lines saved earlier have it without an update.
ALTER TABLE purchase_goods_receipt_lines
    ADD COLUMN cost_amount numeric(18,2)
        GENERATED ALWAYS AS (total_amount + other_amount - input_tax_amount) STORED,
    ADD CONSTRAINT purchase_goods_receipt_lines_cost_amount_non_negative CHECK (cost_amount >= 0),
    -- The stricter check above replaces it.
    DROP CONSTRAINT purchase_goods_receipt_lines_cost_non_negative;

-- +goose Down

ALTER TABLE purchase_goods_receipt_lines
    ADD CONSTRAINT purchase_goods_receipt_lines_cost_non_negative CHECK (total_amount + other_amount >= 0),
    DROP COLUMN cost_amount,
    DROP COLUMN input_tax_amount;
ALTER TABLE purchase_goods_receipts
    DROP COLUMN supplier_tax_invoice_date,
    DROP COLUMN supplier_tax_invoice_number,
    DROP COLUMN input_tax_treatment;
