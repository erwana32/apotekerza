-- name: ListAccountsBySystemKeys :many
SELECT id, system_key
FROM account_accounts
WHERE company_id = sqlc.arg(company_id) AND system_key = ANY(sqlc.arg(system_keys)::text[]);

-- name: NextJournalNumber :one
-- The row stays locked until the posting transaction ends, so numbers have no gaps.
INSERT INTO account_journal_sequences AS s (company_id, period, last_number)
VALUES (sqlc.arg(company_id), sqlc.arg(period), 1)
ON CONFLICT (company_id, period) DO UPDATE SET last_number = s.last_number + 1
RETURNING last_number;

-- name: InsertJournalEntry :exec
INSERT INTO account_journal_entries
    (id, company_id, document_number, entry_date, description, source_type, source_id,
     reverses_entry_id, posted_by)
VALUES
    (sqlc.arg(id), sqlc.arg(company_id), sqlc.arg(document_number), sqlc.arg(entry_date),
     sqlc.arg(description), sqlc.narg(source_type), sqlc.narg(source_id),
     sqlc.narg(reverses_entry_id), sqlc.narg(posted_by));

-- name: InsertJournalLine :exec
INSERT INTO account_journal_lines
    (id, company_id, journal_entry_id, line_no, account_id, debit_amount, credit_amount, description)
VALUES
    (sqlc.arg(id), sqlc.arg(company_id), sqlc.arg(journal_entry_id), sqlc.arg(line_no),
     sqlc.arg(account_id), sqlc.arg(debit_amount), sqlc.arg(credit_amount), sqlc.narg(description));

-- name: GetJournalEntryByID :one
SELECT entry_date, source_type, source_id, reverses_entry_id
FROM account_journal_entries
WHERE id = sqlc.arg(id) AND company_id = sqlc.arg(company_id);

-- name: ListJournalLines :many
SELECT account_id, debit_amount, credit_amount, description
FROM account_journal_lines
WHERE journal_entry_id = sqlc.arg(journal_entry_id)
ORDER BY line_no;
