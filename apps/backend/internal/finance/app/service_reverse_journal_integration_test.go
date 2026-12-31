//go:build integration

package app_test

import (
	"context"
	"errors"
	"sync"
	"testing"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/erwana32/apotekerza/internal/finance/app"
	"github.com/erwana32/apotekerza/internal/finance/domain"
	"github.com/erwana32/apotekerza/internal/platform/db"
	"github.com/erwana32/apotekerza/internal/platform/ids"
	"github.com/erwana32/apotekerza/internal/platform/testutil"
)

func reverse(pool *pgxpool.Pool, company, entry uuid.UUID, date time.Time) (posted app.PostedJournal, err error) {
	err = db.WithTx(context.Background(), pool, func(ctx context.Context, tx pgx.Tx) error {
		posted, err = app.ReverseJournal(ctx, tx, company, entry, date, "Void penjualan", nil)
		return err
	})
	return posted, err
}

func TestReverseJournal_SwapsSidesAndNetsToZero(t *testing.T) {
	ctx := context.Background()
	pool := testutil.NewDatabase(t)
	entry := cashSale(december, "111000.50")
	source := uuid.New()
	entry.SourceType, entry.SourceID = "sale", &source
	original, err := post(pool, entry)
	if err != nil {
		t.Fatalf("post: %v", err)
	}

	reversal, err := reverse(pool, ids.DefaultCompanyID, original.ID, december.AddDate(0, 0, 1))
	if err != nil {
		t.Fatalf("reverse: %v", err)
	}
	if reversal.DocumentNumber != "JU/2027/01/00001" {
		t.Fatalf("number = %s, want the first of January", reversal.DocumentNumber)
	}

	var linked bool
	if err := pool.QueryRow(ctx, `SELECT reverses_entry_id = $2 AND source_type = 'sale' AND source_id = $3
		FROM account_journal_entries WHERE id = $1`, reversal.ID, original.ID, source).Scan(&linked); err != nil || !linked {
		t.Fatalf("reversal does not point to the original and its document: %v", err)
	}
	var cashCredit string
	if err := pool.QueryRow(ctx, `SELECT l.credit_amount FROM account_journal_lines l
		JOIN account_accounts a ON a.id = l.account_id
		WHERE l.journal_entry_id = $1 AND a.system_key = 'cash'`, reversal.ID).Scan(&cashCredit); err != nil {
		t.Fatalf("read the cash line: %v", err)
	}
	if cashCredit != "111000.50" {
		t.Fatalf("cash credit = %s, want 111000.50", cashCredit)
	}
	var unsettled int
	if err := pool.QueryRow(ctx, `SELECT count(*) FROM (SELECT account_id FROM account_journal_lines
		GROUP BY account_id HAVING sum(debit_amount) <> sum(credit_amount)) a`).Scan(&unsettled); err != nil || unsettled != 0 {
		t.Fatalf("accounts that do not net to zero = %d, %v", unsettled, err)
	}
}

func TestReverseJournal_Rejects(t *testing.T) {
	pool := testutil.NewDatabase(t)
	original, err := post(pool, cashSale(december, "1000"))
	if err != nil {
		t.Fatalf("post: %v", err)
	}

	if _, err := reverse(pool, ids.DefaultCompanyID, uuid.New(), december); !errors.Is(err, domain.ErrJournalNotFound) {
		t.Fatalf("unknown journal: %v", err)
	}
	if _, err := reverse(pool, uuid.New(), original.ID, december); !errors.Is(err, domain.ErrJournalNotFound) {
		t.Fatalf("another company: %v", err)
	}
	reversal, err := reverse(pool, ids.DefaultCompanyID, original.ID, december)
	if err != nil {
		t.Fatalf("reverse: %v", err)
	}
	if _, err := reverse(pool, ids.DefaultCompanyID, original.ID, december); !errors.Is(err, domain.ErrJournalAlreadyReversed) {
		t.Fatalf("second reversal: %v", err)
	}
	if _, err := reverse(pool, ids.DefaultCompanyID, reversal.ID, december); !errors.Is(err, domain.ErrJournalNotReversible) {
		t.Fatalf("reversing a reversal: %v", err)
	}
	// The rejected attempts used up no number.
	next, err := post(pool, cashSale(december, "1000"))
	if err != nil || next.DocumentNumber != "JU/2026/12/00003" {
		t.Fatalf("next number = %q, %v; want JU/2026/12/00003", next.DocumentNumber, err)
	}
}

func TestReverseJournal_ConcurrentVoidsReverseOnce(t *testing.T) {
	pool := testutil.NewDatabase(t)
	original, err := post(pool, cashSale(december, "1000"))
	if err != nil {
		t.Fatalf("post: %v", err)
	}
	failures := make([]error, 5)
	var wg sync.WaitGroup
	for i := range failures {
		wg.Go(func() {
			_, failures[i] = reverse(pool, ids.DefaultCompanyID, original.ID, december)
		})
	}
	wg.Wait()
	succeeded := 0
	for _, err := range failures {
		switch {
		case err == nil:
			succeeded++
		case !errors.Is(err, domain.ErrJournalAlreadyReversed):
			t.Fatalf("unexpected error: %v", err)
		}
	}
	if succeeded != 1 || count(t, pool, "account_journal_entries") != 2 {
		t.Fatalf("successful reversals = %d, want 1", succeeded)
	}
}
