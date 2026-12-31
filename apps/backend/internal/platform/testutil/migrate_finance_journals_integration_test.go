//go:build integration

package testutil_test

import (
	"context"
	"errors"
	"testing"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/erwana32/apotekerza/internal/platform/ids"
	"github.com/erwana32/apotekerza/internal/platform/testutil"
)

// These tests write the journal tables directly, the way a module that skips
// finance.PostJournal would: the database alone must protect the ledger.

type journalLine struct {
	account uuid.UUID
	debit   string
	credit  string
}

const insertJournalEntry = `INSERT INTO account_journal_entries
	(id, company_id, document_number, entry_date, description, reverses_entry_id)
	VALUES ($1, $2, $3, '2026-12-31', 'Jurnal uji', $4)`

const insertJournalLine = `INSERT INTO account_journal_lines
	(id, company_id, journal_entry_id, line_no, account_id, debit_amount, credit_amount)
	VALUES ($1, $2, $3, $4, $5, $6::numeric, $7::numeric)`

// postRaw inserts a header and its lines in one transaction and returns the
// first error, including one raised at commit.
func postRaw(t *testing.T, pool *pgxpool.Pool, number string, reverses any, lines ...journalLine) (uuid.UUID, error) {
	t.Helper()
	ctx := context.Background()
	entry := uuid.New()
	err := pgx.BeginFunc(ctx, pool, func(tx pgx.Tx) error {
		if _, err := tx.Exec(ctx, insertJournalEntry, entry, ids.DefaultCompanyID, number, reverses); err != nil {
			return err
		}
		for i, l := range lines {
			if _, err := tx.Exec(ctx, insertJournalLine,
				uuid.New(), ids.DefaultCompanyID, entry, i+1, l.account, l.debit, l.credit); err != nil {
				return err
			}
		}
		return nil
	})
	return entry, err
}

func accountID(t *testing.T, pool *pgxpool.Pool, systemKey string) uuid.UUID {
	t.Helper()
	var id uuid.UUID
	if err := pool.QueryRow(context.Background(),
		`SELECT id FROM account_accounts WHERE company_id = $1 AND system_key = $2`,
		ids.DefaultCompanyID, systemKey).Scan(&id); err != nil {
		t.Fatalf("account %s: %v", systemKey, err)
	}
	return id
}

func wantConstraint(t *testing.T, err error, constraint string) {
	t.Helper()
	var pgErr *pgconn.PgError
	if !errors.As(err, &pgErr) || pgErr.ConstraintName != constraint {
		t.Fatalf("error = %v, want a violation of %s", err, constraint)
	}
}

func TestJournals_RejectsUnbalancedAtCommit(t *testing.T) {
	pool := testutil.NewDatabase(t)
	cash, revenue := accountID(t, pool, "cash"), accountID(t, pool, "sales_revenue")

	cases := []struct {
		name  string
		lines []journalLine
	}{
		{"no lines", nil},
		{"one side only", []journalLine{{cash, "100.00", "0"}}},
		{"totals differ by one cent", []journalLine{{cash, "100.00", "0"}, {revenue, "0", "99.99"}}},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			_, err := postRaw(t, pool, "JU/2026/12/00001", nil, tc.lines...)
			wantConstraint(t, err, "account_journal_entries_balanced")
			if got := countRows(t, pool, `SELECT count(*) FROM account_journal_entries`); got != 0 {
				t.Fatalf("journals left behind = %d, want 0", got)
			}
		})
	}
}

func TestJournals_AcceptsBalancedInsideSavepoint(t *testing.T) {
	ctx := context.Background()
	pool := testutil.NewDatabase(t)
	cash, revenue := accountID(t, pool, "cash"), accountID(t, pool, "sales_revenue")
	entry := uuid.New()

	err := pgx.BeginFunc(ctx, pool, func(tx pgx.Tx) error {
		if _, err := tx.Exec(ctx, insertJournalEntry, entry, ids.DefaultCompanyID, "JU/2026/12/00001", nil); err != nil {
			return err
		}
		// A nested pgx transaction is a savepoint.
		return pgx.BeginFunc(ctx, tx, func(sp pgx.Tx) error {
			if _, err := sp.Exec(ctx, insertJournalLine,
				uuid.New(), ids.DefaultCompanyID, entry, 1, cash, "100.00", "0"); err != nil {
				return err
			}
			_, err := sp.Exec(ctx, insertJournalLine,
				uuid.New(), ids.DefaultCompanyID, entry, 2, revenue, "0", "100.00")
			return err
		})
	})
	if err != nil {
		t.Fatalf("post a balanced journal: %v", err)
	}
}

func TestJournals_AppendOnly(t *testing.T) {
	ctx := context.Background()
	pool := testutil.NewDatabase(t)
	cash, revenue := accountID(t, pool, "cash"), accountID(t, pool, "sales_revenue")
	entry, err := postRaw(t, pool, "JU/2026/12/00001", nil,
		journalLine{cash, "100.00", "0"}, journalLine{revenue, "0", "100.00"})
	if err != nil {
		t.Fatalf("post: %v", err)
	}

	for _, statement := range []string{
		`UPDATE account_journal_entries SET description = 'Diubah'`,
		`DELETE FROM account_journal_entries`,
		`TRUNCATE account_journal_entries CASCADE`,
		`UPDATE account_journal_lines SET debit_amount = debit_amount`,
		`DELETE FROM account_journal_lines`,
		`TRUNCATE account_journal_lines`,
	} {
		t.Run(statement, func(t *testing.T) {
			_, err := pool.Exec(ctx, statement)
			var pgErr *pgconn.PgError
			if !errors.As(err, &pgErr) || pgErr.Code != "23001" {
				t.Fatalf("error = %v, want restrict_violation", err)
			}
		})
	}

	t.Run("a balanced pair cannot be added later", func(t *testing.T) {
		_, err := pool.Exec(ctx, insertJournalLine,
			uuid.New(), ids.DefaultCompanyID, entry, 3, cash, "5.00", "0")
		wantConstraint(t, err, "account_journal_lines_same_transaction")
	})
}

func TestJournals_RejectsInvalidRows(t *testing.T) {
	ctx := context.Background()
	pool := testutil.NewDatabase(t)
	cash, revenue := accountID(t, pool, "cash"), accountID(t, pool, "sales_revenue")
	balanced := []journalLine{{cash, "100.00", "0"}, {revenue, "0", "100.00"}}

	t.Run("line with both sides", func(t *testing.T) {
		_, err := postRaw(t, pool, "JU/2026/12/00001", nil, journalLine{cash, "1.00", "1.00"})
		wantConstraint(t, err, "account_journal_lines_debit_amount_one_side")
	})
	t.Run("negative amount", func(t *testing.T) {
		_, err := postRaw(t, pool, "JU/2026/12/00001", nil, journalLine{cash, "-1.00", "0"})
		wantConstraint(t, err, "account_journal_lines_debit_amount_one_side")
	})
	t.Run("empty line description", func(t *testing.T) {
		mustFail := pgx.BeginFunc(ctx, pool, func(tx pgx.Tx) error {
			entry := uuid.New()
			if _, err := tx.Exec(ctx, insertJournalEntry, entry, ids.DefaultCompanyID, "JU/2026/12/00009", nil); err != nil {
				return err
			}
			_, err := tx.Exec(ctx, `INSERT INTO account_journal_lines
				(id, company_id, journal_entry_id, line_no, account_id, debit_amount, description)
				VALUES ($1, $2, $3, 1, $4, 1, '')`, uuid.New(), ids.DefaultCompanyID, entry, cash)
			return err
		})
		wantConstraint(t, mustFail, "account_journal_lines_description_length")
	})
	t.Run("account of another company", func(t *testing.T) {
		otherCompany, otherAccount := uuid.New(), uuid.New()
		mustExec(t, pool, `INSERT INTO ms_companies (id, name) VALUES ($1, 'Apotek Uji Kedua')`, otherCompany)
		mustExec(t, pool, `INSERT INTO account_accounts (id, company_id, code, name, account_type)
			VALUES ($1, $2, '1-1100', 'Kas', 'asset')`, otherAccount, otherCompany)
		_, err := postRaw(t, pool, "JU/2026/12/00001", nil, journalLine{otherAccount, "1.00", "0"})
		wantConstraint(t, err, "account_journal_lines_account_id_company_id_fkey")
	})
	t.Run("a journal is reversed only once and numbers are unique", func(t *testing.T) {
		original, err := postRaw(t, pool, "JU/2026/12/00001", nil, balanced...)
		if err != nil {
			t.Fatalf("post: %v", err)
		}
		_, err = postRaw(t, pool, "JU/2026/12/00001", nil, balanced...)
		wantConstraint(t, err, "account_journal_entries_company_id_document_number_key")
		if _, err = postRaw(t, pool, "JU/2026/12/00002", original, balanced...); err != nil {
			t.Fatalf("reverse: %v", err)
		}
		_, err = postRaw(t, pool, "JU/2026/12/00003", original, balanced...)
		wantConstraint(t, err, "account_journal_entries_reverses_entry_id_key")
	})
	t.Run("sequence period must be the first day of a month", func(t *testing.T) {
		_, err := pool.Exec(ctx, `INSERT INTO account_journal_sequences (company_id, period, last_number)
			VALUES ($1, '2026-12-31', 1)`, ids.DefaultCompanyID)
		wantConstraint(t, err, "account_journal_sequences_period_first_day")
	})
}
