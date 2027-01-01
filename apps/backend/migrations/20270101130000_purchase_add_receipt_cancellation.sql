-- +goose Up

-- A posted receipt can be cancelled (ADR-0010). Its stock and journal are taken
-- back by reversing rows; the header only records that it happened, when, who,
-- and why. Decided by the developer on 2027-01-01.

ALTER TABLE purchase_goods_receipts
    ADD COLUMN cancelled_at  timestamptz,
    ADD COLUMN cancelled_by  uuid REFERENCES id_users (id) ON DELETE RESTRICT,
    ADD COLUMN cancel_reason text,
    DROP CONSTRAINT purchase_goods_receipts_status_allowed,
    ADD CONSTRAINT purchase_goods_receipts_status_allowed
        CHECK (status IN ('posted', 'cancelled')),
    ADD CONSTRAINT purchase_goods_receipts_cancelled_at_matches_status
        CHECK ((status = 'cancelled') = (cancelled_at IS NOT NULL)),
    ADD CONSTRAINT purchase_goods_receipts_cancel_reason_matches_status
        CHECK ((status = 'cancelled') = (cancel_reason IS NOT NULL)),
    ADD CONSTRAINT purchase_goods_receipts_cancelled_by_only_cancelled
        CHECK (cancelled_by IS NULL OR status = 'cancelled'),
    ADD CONSTRAINT purchase_goods_receipts_cancel_reason_length
        CHECK (cancel_reason = btrim(cancel_reason) AND char_length(cancel_reason) BETWEEN 1 AND 200);

-- The one change a header allows: posted to cancelled, filling the cancellation
-- columns and nothing else. Lines stay immutable.
-- +goose StatementBegin
CREATE FUNCTION purchase_goods_receipts_cancel_only() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE
    cancellation text[] := ARRAY['status', 'cancelled_at', 'cancelled_by', 'cancel_reason'];
BEGIN
    IF TG_OP = 'INSERT' THEN
        -- Other statuses are left to the status CHECK.
        IF NEW.status <> 'cancelled' THEN
            RETURN NEW;
        END IF;
    ELSIF OLD.status = 'posted' AND NEW.status = 'cancelled'
        AND to_jsonb(NEW) - cancellation = to_jsonb(OLD) - cancellation THEN
        NEW.cancelled_at := transaction_timestamp();
        RETURN NEW;
    END IF;
    RAISE EXCEPTION 'goods receipt %: only a posted receipt can be changed, and only to cancel it', NEW.id
        USING ERRCODE = 'restrict_violation',
              CONSTRAINT = 'purchase_goods_receipts_cancel_only';
END;
$$;
-- +goose StatementEnd

DROP TRIGGER purchase_goods_receipts_no_update_delete ON purchase_goods_receipts;
CREATE TRIGGER purchase_goods_receipts_cancel_only
    BEFORE INSERT OR UPDATE ON purchase_goods_receipts
    FOR EACH ROW EXECUTE FUNCTION purchase_goods_receipts_cancel_only();
CREATE TRIGGER purchase_goods_receipts_no_delete
    BEFORE DELETE ON purchase_goods_receipts
    FOR EACH ROW EXECUTE FUNCTION purchase_goods_receipts_append_only();

-- +goose Down

-- Fails while cancelled receipts exist: their history is not rewritten.
ALTER TABLE purchase_goods_receipts
    DROP CONSTRAINT purchase_goods_receipts_status_allowed,
    ADD CONSTRAINT purchase_goods_receipts_status_allowed CHECK (status = 'posted');

DROP TRIGGER purchase_goods_receipts_no_delete ON purchase_goods_receipts;
DROP TRIGGER purchase_goods_receipts_cancel_only ON purchase_goods_receipts;
DROP FUNCTION purchase_goods_receipts_cancel_only();
CREATE TRIGGER purchase_goods_receipts_no_update_delete
    BEFORE UPDATE OR DELETE ON purchase_goods_receipts
    FOR EACH ROW EXECUTE FUNCTION purchase_goods_receipts_append_only();

ALTER TABLE purchase_goods_receipts
    DROP CONSTRAINT purchase_goods_receipts_cancel_reason_length,
    DROP CONSTRAINT purchase_goods_receipts_cancelled_by_only_cancelled,
    DROP CONSTRAINT purchase_goods_receipts_cancel_reason_matches_status,
    DROP CONSTRAINT purchase_goods_receipts_cancelled_at_matches_status,
    DROP COLUMN cancel_reason,
    DROP COLUMN cancelled_by,
    DROP COLUMN cancelled_at;
