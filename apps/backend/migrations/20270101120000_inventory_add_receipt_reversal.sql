-- +goose Up

-- Cancelling a receipt takes its stock out again with reversing movements
-- (ADR-0004, ADR-0010). Each names the movement it reverses. Decided by the
-- developer on 2027-01-01.

ALTER TABLE stock_movements
    ADD COLUMN reverses_movement_id uuid,
    -- Lets a reversal reference a movement with its batch and warehouse.
    ADD CONSTRAINT stock_movements_id_batch_id_warehouse_id_key UNIQUE (id, batch_id, warehouse_id);

ALTER TABLE stock_movements
    -- A movement is reversed at most once.
    ADD CONSTRAINT stock_movements_reverses_movement_id_key UNIQUE (reverses_movement_id),
    ADD CONSTRAINT stock_movements_reverses_movement_id_batch_id_warehouse_id_fkey
        FOREIGN KEY (reverses_movement_id, batch_id, warehouse_id)
        REFERENCES stock_movements (id, batch_id, warehouse_id) ON DELETE RESTRICT,
    ADD CONSTRAINT stock_movements_reverses_movement_id_reversal_only
        CHECK ((reason = 'receipt_reversal') = (reverses_movement_id IS NOT NULL)),
    DROP CONSTRAINT stock_movements_reason_allowed,
    ADD CONSTRAINT stock_movements_reason_allowed
        CHECK (reason IN ('receipt', 'issue', 'receipt_reversal')),
    DROP CONSTRAINT stock_movements_quantity_direction,
    ADD CONSTRAINT stock_movements_quantity_direction
        CHECK ((reason = 'receipt' AND quantity > 0)
            OR (reason IN ('issue', 'receipt_reversal') AND quantity < 0));

-- +goose Down

-- Fails while reversing movements exist: the stock book is never rewritten.
ALTER TABLE stock_movements
    DROP CONSTRAINT stock_movements_quantity_direction,
    ADD CONSTRAINT stock_movements_quantity_direction
        CHECK ((reason = 'receipt' AND quantity > 0) OR (reason = 'issue' AND quantity < 0)),
    DROP CONSTRAINT stock_movements_reason_allowed,
    ADD CONSTRAINT stock_movements_reason_allowed CHECK (reason IN ('receipt', 'issue')),
    DROP CONSTRAINT stock_movements_reverses_movement_id_reversal_only,
    DROP CONSTRAINT stock_movements_reverses_movement_id_batch_id_warehouse_id_fkey,
    DROP CONSTRAINT stock_movements_reverses_movement_id_key;

ALTER TABLE stock_movements
    DROP CONSTRAINT stock_movements_id_batch_id_warehouse_id_key,
    DROP COLUMN reverses_movement_id;
