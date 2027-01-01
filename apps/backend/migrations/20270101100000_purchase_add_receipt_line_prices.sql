-- +goose Up

-- A goods receipt keeps what the supplier's invoice says: the price of a unit,
-- the discount, and the PPN of each line. Decided by the developer on
-- 2027-01-01.
--
-- Lines saved before this migration have no unit price: it was never entered.
-- Adding a column with a default does not fire the append-only triggers.

ALTER TABLE purchase_goods_receipts
    ADD COLUMN tax_mode text NOT NULL DEFAULT 'none',
    ADD CONSTRAINT purchase_goods_receipts_tax_mode_allowed
        CHECK (tax_mode IN ('excluded', 'included', 'none'));

-- total_amount stays what is owed for the line, PPN included.
ALTER TABLE purchase_goods_receipt_lines
    ADD COLUMN unit_price_amount numeric(18,2),
    ADD COLUMN discount_type     text NOT NULL DEFAULT 'percent',
    -- What was typed: a percentage, or rupiah off the whole line.
    ADD COLUMN discount_value    numeric(18,2) NOT NULL DEFAULT 0,
    ADD COLUMN discount_amount   numeric(18,2) NOT NULL DEFAULT 0,
    -- The rule and rate are copied at receipt time.
    ADD COLUMN tax_rule_id       uuid REFERENCES ms_tax_rules (id) ON DELETE RESTRICT,
    ADD COLUMN tax_rate_percent  numeric(5,2) NOT NULL DEFAULT 0,
    ADD COLUMN tax_amount        numeric(18,2) NOT NULL DEFAULT 0,
    ADD CONSTRAINT purchase_goods_receipt_lines_unit_price_amount_non_negative
        CHECK (unit_price_amount >= 0),
    ADD CONSTRAINT purchase_goods_receipt_lines_discount_type_allowed
        CHECK (discount_type IN ('percent', 'amount')),
    ADD CONSTRAINT purchase_goods_receipt_lines_discount_value_non_negative
        CHECK (discount_value >= 0),
    ADD CONSTRAINT purchase_goods_receipt_lines_discount_value_percent_range
        CHECK (discount_type <> 'percent' OR discount_value <= 100),
    ADD CONSTRAINT purchase_goods_receipt_lines_discount_amount_range
        CHECK (discount_amount >= 0
            AND (unit_price_amount IS NULL
                OR discount_amount <= round(quantity * unit_price_amount, 2))),
    ADD CONSTRAINT purchase_goods_receipt_lines_tax_rate_percent_range
        CHECK (tax_rate_percent BETWEEN 0 AND 100),
    ADD CONSTRAINT purchase_goods_receipt_lines_tax_amount_range
        CHECK (tax_amount >= 0 AND tax_amount <= total_amount),
    ADD CONSTRAINT purchase_goods_receipt_lines_tax_amount_has_rule
        CHECK (tax_amount = 0 OR tax_rule_id IS NOT NULL),
    -- The price before PPN was added, or with it when the price already had it.
    ADD CONSTRAINT purchase_goods_receipt_lines_total_amount_priced
        CHECK (unit_price_amount IS NULL OR total_amount IN (
            round(quantity * unit_price_amount, 2) - discount_amount,
            round(quantity * unit_price_amount, 2) - discount_amount + tax_amount));

-- NOT VALID: every new line must have its price; lines saved before this
-- migration are not checked.
ALTER TABLE purchase_goods_receipt_lines
    ADD CONSTRAINT purchase_goods_receipt_lines_unit_price_amount_required
        CHECK (unit_price_amount IS NOT NULL) NOT VALID;

-- +goose Down

ALTER TABLE purchase_goods_receipt_lines
    DROP COLUMN unit_price_amount,
    DROP COLUMN discount_type,
    DROP COLUMN discount_value,
    DROP COLUMN discount_amount,
    DROP COLUMN tax_rule_id,
    DROP COLUMN tax_rate_percent,
    DROP COLUMN tax_amount;
ALTER TABLE purchase_goods_receipts DROP COLUMN tax_mode;
