//go:build integration

package app_test

import (
	"context"
	"errors"
	"os"
	"slices"
	"sync"
	"testing"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/shopspring/decimal"

	"github.com/erwana32/apotekerza/internal/finance/app"
	"github.com/erwana32/apotekerza/internal/finance/domain"
	"github.com/erwana32/apotekerza/internal/platform/db"
	"github.com/erwana32/apotekerza/internal/platform/ids"
	"github.com/erwana32/apotekerza/internal/platform/money"
	"github.com/erwana32/apotekerza/internal/platform/testutil"
)

func TestMain(m *testing.M) { os.Exit(testutil.RunMain(m)) }

func cashSale(date time.Time, total string) domain.JournalEntry {
	value := money.Money{Decimal: decimal.RequireFromString(total)}
	return domain.JournalEntry{
		CompanyID: ids.DefaultCompanyID, EntryDate: date, Description: "Penjualan tunai",
		Lines: []domain.JournalLine{
			{Account: domain.Cash, Debit: value},
			{Account: domain.SalesRevenue, Credit: value},
		},
	}
}

func post(pool *pgxpool.Pool, entry domain.JournalEntry) (posted app.PostedJournal, err error) {
	err = db.WithTx(context.Background(), pool, func(ctx context.Context, tx pgx.Tx) error {
		posted, err = app.PostJournal(ctx, tx, entry, nil)
		return err
	})
	return posted, err
}

func count(t *testing.T, pool *pgxpool.Pool, table string) (n int) {
	t.Helper()
	if err := pool.QueryRow(context.Background(), "SELECT count(*) FROM "+table).Scan(&n); err != nil {
		t.Fatalf("count %s: %v", table, err)
	}
	return n
}

var december = time.Date(2026, 12, 31, 0, 0, 0, 0, time.UTC)

func TestPostJournal_WritesHeaderAndLines(t *testing.T) {
	pool := testutil.NewDatabase(t)
	entry := cashSale(december, "111000.50")
	source := uuid.New()
	entry.SourceType, entry.SourceID = "sale", &source

	posted, err := post(pool, entry)
	if err != nil {
		t.Fatalf("post: %v", err)
	}

	var got string
	err = pool.QueryRow(context.Background(), `
		SELECT concat_ws('|', e.document_number, e.entry_date, e.status, e.source_type, e.source_id = $2,
			string_agg(concat_ws(' ', l.line_no, a.system_key, l.debit_amount, l.credit_amount), ', ' ORDER BY l.line_no))
		FROM account_journal_entries e
		JOIN account_journal_lines l ON l.journal_entry_id = e.id
		JOIN account_accounts a ON a.id = l.account_id
		WHERE e.id = $1 GROUP BY e.id`, posted.ID, source).Scan(&got)
	if err != nil {
		t.Fatalf("read back: %v", err)
	}
	want := "JU/2026/12/00001|2026-12-31|posted|sale|t|1 cash 111000.50 0.00, 2 sales_revenue 0.00 111000.50"
	if got != want {
		t.Fatalf("journal = %q, want %q", got, want)
	}
}

func TestPostJournal_NumbersRestartEachMonth(t *testing.T) {
	pool := testutil.NewDatabase(t)
	january := december.AddDate(0, 0, 1)
	var got []string
	for _, date := range []time.Time{december, december, january, december} {
		posted, err := post(pool, cashSale(date, "1000"))
		if err != nil {
			t.Fatalf("post: %v", err)
		}
		got = append(got, posted.DocumentNumber)
	}
	want := []string{"JU/2026/12/00001", "JU/2026/12/00002", "JU/2027/01/00001", "JU/2026/12/00003"}
	if !slices.Equal(got, want) {
		t.Fatalf("numbers = %v, want %v", got, want)
	}
}

func TestPostJournal_RollsBackWithTheCallerAndLeavesNoGap(t *testing.T) {
	pool := testutil.NewDatabase(t)
	failure := errors.New("the document failed after posting")

	err := db.WithTx(context.Background(), pool, func(ctx context.Context, tx pgx.Tx) error {
		if _, err := app.PostJournal(ctx, tx, cashSale(december, "1000"), nil); err != nil {
			return err
		}
		return failure
	})
	if !errors.Is(err, failure) {
		t.Fatalf("error = %v, want the caller's failure", err)
	}
	if got := count(t, pool, "account_journal_entries") + count(t, pool, "account_journal_lines"); got != 0 {
		t.Fatalf("rows left behind = %d, want 0", got)
	}
	posted, err := post(pool, cashSale(december, "1000"))
	if err != nil || posted.DocumentNumber != "JU/2026/12/00001" {
		t.Fatalf("next posting = %q, %v; want the first number", posted.DocumentNumber, err)
	}
}

func TestPostJournal_ConcurrentPostingsGetConsecutiveNumbers(t *testing.T) {
	pool := testutil.NewDatabase(t)
	const postings = 20
	numbers := make([]string, postings)
	failures := make([]error, postings)
	var wg sync.WaitGroup
	for i := range postings {
		wg.Go(func() {
			posted, err := post(pool, cashSale(december, "1000"))
			numbers[i], failures[i] = posted.DocumentNumber, err
		})
	}
	wg.Wait()
	if err := errors.Join(failures...); err != nil {
		t.Fatalf("post: %v", err)
	}
	slices.Sort(numbers)
	for i, number := range numbers {
		if want := domain.JournalNumber(december, int32(i+1)); number != want {
			t.Fatalf("number %d = %s, want %s (all: %v)", i, number, want, numbers)
		}
	}
}

func TestPostJournal_RejectsAndWritesNothing(t *testing.T) {
	pool := testutil.NewDatabase(t)

	unbalanced := cashSale(december, "1000")
	unbalanced.Lines = unbalanced.Lines[:1]
	if _, err := post(pool, unbalanced); !errors.Is(err, domain.ErrJournalUnbalanced) {
		t.Fatalf("error = %v, want JOURNAL_UNBALANCED", err)
	}
	// A company without a chart of accounts.
	noChart := cashSale(december, "1000")
	noChart.CompanyID = uuid.New()
	if _, err := post(pool, noChart); !errors.Is(err, domain.ErrAccountNotFound) {
		t.Fatalf("error = %v, want ACCOUNT_NOT_FOUND", err)
	}
	if got := count(t, pool, "account_journal_entries") + count(t, pool, "account_journal_sequences"); got != 0 {
		t.Fatalf("rows written = %d, want 0", got)
	}
}
