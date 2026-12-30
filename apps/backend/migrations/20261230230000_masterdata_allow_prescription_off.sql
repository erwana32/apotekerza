-- "Memerlukan resep" may be switched off for any drug class (decided by the
-- developer on 2026-12-30; Needs APJ confirmation). Only the rule goes; no row
-- changes.

-- +goose Up
ALTER TABLE ms_products DROP CONSTRAINT ms_products_requires_prescription_controlled;

-- +goose Down
-- Fails while a controlled-class product has the switch off: turn it on first.
ALTER TABLE ms_products ADD CONSTRAINT ms_products_requires_prescription_controlled
    CHECK (drug_class IS NULL
        OR drug_class NOT IN ('prescription', 'oot', 'psychotropic', 'narcotic', 'precursor')
        OR requires_prescription);
