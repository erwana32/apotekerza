-- +goose Up

-- Every table with updated_at records who touched the row last, so a list or a
-- detail screen can show "Dibuat oleh"/"Diubah oleh" without reading the audit
-- log. identity_audit_log stays the full history (ADR-0010); these two columns
-- hold only the most recent actor.
--
-- NULL means a system action (the builtin Administrator seed), a command run
-- before a session exists, or a row older than these columns. No index: the
-- values are only read next to the row itself.
--
-- ON DELETE RESTRICT keeps a user referenced by history from being removed;
-- users are deactivated, never deleted.

ALTER TABLE identity_users
    ADD COLUMN created_by uuid REFERENCES identity_users (id) ON DELETE RESTRICT,
    ADD COLUMN updated_by uuid REFERENCES identity_users (id) ON DELETE RESTRICT;

ALTER TABLE identity_access_groups
    ADD COLUMN created_by uuid REFERENCES identity_users (id) ON DELETE RESTRICT,
    ADD COLUMN updated_by uuid REFERENCES identity_users (id) ON DELETE RESTRICT;

-- +goose Down

ALTER TABLE identity_access_groups
    DROP COLUMN IF EXISTS updated_by,
    DROP COLUMN IF EXISTS created_by;

ALTER TABLE identity_users
    DROP COLUMN IF EXISTS updated_by,
    DROP COLUMN IF EXISTS created_by;
