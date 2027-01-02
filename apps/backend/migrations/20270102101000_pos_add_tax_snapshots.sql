-- +goose Up

-- A sale line keeps whether its price included PPN and what its stock cost
-- (ADR-0012). No sale exists yet, so the columns need no default.

ALTER TABLE pos_sale_lines
    ADD COLUMN is_tax_inclusive boolean NOT NULL,
    ADD COLUMN cost_amount numeric(18,2) NOT NULL,
    ADD CONSTRAINT pos_sale_lines_cost_amount_non_negative CHECK (cost_amount >= 0),
    DROP CONSTRAINT pos_sale_lines_total_amount_priced,
    -- The typed price times the quantity is the total when it held PPN, and the
    -- amount before PPN when PPN is added. Also means the price is above zero.
    ADD CONSTRAINT pos_sale_lines_total_amount_priced
        CHECK (total_amount > 0 AND round(quantity * unit_price_amount, 2)
            = CASE WHEN is_tax_inclusive THEN total_amount ELSE subtotal_amount END);

-- +goose Down

ALTER TABLE pos_sale_lines
    DROP CONSTRAINT pos_sale_lines_total_amount_priced,
    DROP COLUMN cost_amount,
    DROP COLUMN is_tax_inclusive,
    ADD CONSTRAINT pos_sale_lines_total_amount_priced
        CHECK (total_amount > 0 AND total_amount = round(quantity * unit_price_amount, 2));
