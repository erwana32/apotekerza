-- +goose Up

-- Journals (jurnal): a header and its lines, append-only (ADR-0004). A journal
-- is always 'posted'; a correction is a new journal that reverses it. Decided by
-- the developer on 2026-12-31.

-- Lets a line reference an account together with its company.
ALTER TABLE account_accounts
    ADD CONSTRAINT account_accounts_id_company_id_key UNIQUE (id, company_id);

CREATE TABLE account_journal_entries (
    id                uuid PRIMARY KEY,
    company_id        uuid NOT NULL REFERENCES ms_companies (id) ON DELETE RESTRICT,
    document_number   text NOT NULL,
    entry_date        date NOT NULL,
    status            text NOT NULL DEFAULT 'posted',
    currency          text NOT NULL DEFAULT 'IDR',
    description       text NOT NULL,
    source_type       text,
    source_id         uuid,
    reverses_entry_id uuid,
    -- Overwritten by a trigger with the time of the posting transaction.
    posted_at         timestamptz NOT NULL DEFAULT now(),
    posted_by         uuid REFERENCES id_users (id) ON DELETE RESTRICT,
    CONSTRAINT account_journal_entries_id_company_id_key UNIQUE (id, company_id),
    CONSTRAINT account_journal_entries_company_id_document_number_key
        UNIQUE (company_id, document_number),
    CONSTRAINT account_journal_entries_reverses_entry_id_key UNIQUE (reverses_entry_id),
    CONSTRAINT account_journal_entries_reverses_entry_id_company_id_fkey
        FOREIGN KEY (reverses_entry_id, company_id)
        REFERENCES account_journal_entries (id, company_id) ON DELETE RESTRICT,
    CONSTRAINT account_journal_entries_reverses_entry_id_not_self CHECK (reverses_entry_id <> id),
    CONSTRAINT account_journal_entries_document_number_format
        CHECK (document_number ~ '^JU/[0-9]{4}/[0-9]{2}/[0-9]{5,}$'),
    CONSTRAINT account_journal_entries_status_allowed CHECK (status = 'posted'),
    CONSTRAINT account_journal_entries_currency_allowed CHECK (currency = 'IDR'),
    CONSTRAINT account_journal_entries_description_trimmed CHECK (description = btrim(description)),
    CONSTRAINT account_journal_entries_description_length
        CHECK (char_length(description) BETWEEN 1 AND 200),
    CONSTRAINT account_journal_entries_source_type_complete
        CHECK ((source_type IS NULL) = (source_id IS NULL)),
    CONSTRAINT account_journal_entries_source_type_format CHECK (source_type ~ '^[a-z_]+$')
);
CREATE INDEX account_journal_entries_source_type_source_id_idx
    ON account_journal_entries (source_type, source_id);

CREATE TABLE account_journal_lines (
    id               uuid PRIMARY KEY,
    company_id       uuid NOT NULL REFERENCES ms_companies (id) ON DELETE RESTRICT,
    journal_entry_id uuid NOT NULL,
    line_no          integer NOT NULL,
    account_id       uuid NOT NULL,
    debit_amount     numeric(18,2) NOT NULL DEFAULT 0,
    credit_amount    numeric(18,2) NOT NULL DEFAULT 0,
    description      text,
    CONSTRAINT account_journal_lines_journal_entry_id_line_no_key UNIQUE (journal_entry_id, line_no),
    CONSTRAINT account_journal_lines_journal_entry_id_company_id_fkey
        FOREIGN KEY (journal_entry_id, company_id)
        REFERENCES account_journal_entries (id, company_id) ON DELETE RESTRICT,
    CONSTRAINT account_journal_lines_account_id_company_id_fkey
        FOREIGN KEY (account_id, company_id)
        REFERENCES account_accounts (id, company_id) ON DELETE RESTRICT,
    CONSTRAINT account_journal_lines_line_no_positive CHECK (line_no > 0),
    CONSTRAINT account_journal_lines_description_trimmed CHECK (description = btrim(description)),
    CONSTRAINT account_journal_lines_description_length
        CHECK (char_length(description) BETWEEN 1 AND 200),
    -- Neither amount is negative and exactly one of them is above zero.
    CONSTRAINT account_journal_lines_debit_amount_one_side
        CHECK (debit_amount >= 0 AND credit_amount >= 0 AND (debit_amount > 0) <> (credit_amount > 0))
);
CREATE INDEX account_journal_lines_account_id_idx ON account_journal_lines (account_id);

-- One counter per company and month, so journal numbers have no gaps: a rolled
-- back posting also rolls back its number.
CREATE TABLE account_journal_sequences (
    company_id  uuid NOT NULL REFERENCES ms_companies (id) ON DELETE RESTRICT,
    period      date NOT NULL,
    last_number integer NOT NULL,
    PRIMARY KEY (company_id, period),
    CONSTRAINT account_journal_sequences_period_first_day CHECK (extract(day FROM period) = 1),
    CONSTRAINT account_journal_sequences_last_number_positive CHECK (last_number > 0)
);

-- +goose StatementBegin
CREATE FUNCTION account_journal_entries_append_only() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
    RAISE EXCEPTION '% is append-only: % is not allowed', TG_TABLE_NAME, TG_OP
        USING ERRCODE = 'restrict_violation';
END;
$$;
-- +goose StatementEnd

CREATE TRIGGER account_journal_entries_no_update_delete
    BEFORE UPDATE OR DELETE ON account_journal_entries
    FOR EACH ROW EXECUTE FUNCTION account_journal_entries_append_only();
CREATE TRIGGER account_journal_entries_no_truncate
    BEFORE TRUNCATE ON account_journal_entries
    FOR EACH STATEMENT EXECUTE FUNCTION account_journal_entries_append_only();
CREATE TRIGGER account_journal_lines_no_update_delete
    BEFORE UPDATE OR DELETE ON account_journal_lines
    FOR EACH ROW EXECUTE FUNCTION account_journal_entries_append_only();
CREATE TRIGGER account_journal_lines_no_truncate
    BEFORE TRUNCATE ON account_journal_lines
    FOR EACH STATEMENT EXECUTE FUNCTION account_journal_entries_append_only();

-- +goose StatementBegin
CREATE FUNCTION account_journal_entries_set_posted_at() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
    NEW.posted_at := transaction_timestamp();
    RETURN NEW;
END;
$$;
-- +goose StatementEnd

CREATE TRIGGER account_journal_entries_set_posted_at
    BEFORE INSERT ON account_journal_entries
    FOR EACH ROW EXECUTE FUNCTION account_journal_entries_set_posted_at();

-- A line belongs to the transaction that posted its journal. Comparing the time
-- (not xmin) also works inside savepoints.
-- +goose StatementBegin
CREATE FUNCTION account_journal_lines_same_transaction() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE
    entry_posted_at timestamptz;
BEGIN
    SELECT posted_at INTO entry_posted_at
    FROM account_journal_entries WHERE id = NEW.journal_entry_id;
    -- A missing entry is left to the foreign key.
    IF FOUND AND entry_posted_at <> transaction_timestamp() THEN
        RAISE EXCEPTION 'journal % is already posted: lines cannot be added', NEW.journal_entry_id
            USING ERRCODE = 'restrict_violation',
                  CONSTRAINT = 'account_journal_lines_same_transaction';
    END IF;
    RETURN NEW;
END;
$$;
-- +goose StatementEnd

CREATE TRIGGER account_journal_lines_same_transaction
    BEFORE INSERT ON account_journal_lines
    FOR EACH ROW EXECUTE FUNCTION account_journal_lines_same_transaction();

-- Checked at commit, so the lines can be inserted one by one. The trigger on the
-- header catches a journal with no lines at all.
-- +goose StatementBegin
CREATE FUNCTION account_journal_entries_balanced() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE
    entry_id     uuid;
    line_count   bigint;
    total_debit  numeric;
    total_credit numeric;
BEGIN
    IF TG_TABLE_NAME = 'account_journal_entries' THEN
        entry_id := NEW.id;
    ELSE
        entry_id := NEW.journal_entry_id;
    END IF;
    SELECT count(*), coalesce(sum(debit_amount), 0), coalesce(sum(credit_amount), 0)
    INTO line_count, total_debit, total_credit
    FROM account_journal_lines WHERE journal_entry_id = entry_id;
    IF line_count = 0 OR total_debit <> total_credit THEN
        RAISE EXCEPTION 'journal % is unbalanced: % lines, debit %, credit %',
            entry_id, line_count, total_debit, total_credit
            USING ERRCODE = 'check_violation',
                  CONSTRAINT = 'account_journal_entries_balanced';
    END IF;
    RETURN NULL;
END;
$$;
-- +goose StatementEnd

CREATE CONSTRAINT TRIGGER account_journal_entries_balanced
    AFTER INSERT ON account_journal_entries
    DEFERRABLE INITIALLY DEFERRED
    FOR EACH ROW EXECUTE FUNCTION account_journal_entries_balanced();
CREATE CONSTRAINT TRIGGER account_journal_lines_balanced
    AFTER INSERT ON account_journal_lines
    DEFERRABLE INITIALLY DEFERRED
    FOR EACH ROW EXECUTE FUNCTION account_journal_entries_balanced();

-- +goose Down

DROP TABLE IF EXISTS account_journal_sequences;
DROP TABLE IF EXISTS account_journal_lines;
DROP TABLE IF EXISTS account_journal_entries;
DROP FUNCTION IF EXISTS account_journal_entries_balanced();
DROP FUNCTION IF EXISTS account_journal_lines_same_transaction();
DROP FUNCTION IF EXISTS account_journal_entries_set_posted_at();
DROP FUNCTION IF EXISTS account_journal_entries_append_only();
ALTER TABLE account_accounts DROP CONSTRAINT account_accounts_id_company_id_key;
