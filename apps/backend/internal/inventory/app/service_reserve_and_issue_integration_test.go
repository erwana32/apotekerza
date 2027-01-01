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
	"github.com/shopspring/decimal"

	"github.com/erwana32/apotekerza/internal/inventory/app"
	"github.com/erwana32/apotekerza/internal/inventory/domain"
	"github.com/erwana32/apotekerza/internal/platform/db"
	"github.com/erwana32/apotekerza/internal/platform/ids"
	"github.com/erwana32/apotekerza/internal/platform/money"
	"github.com/erwana32/apotekerza/internal/platform/testutil"
)

func take(product uuid.UUID, quantity string) app.IssueLine {
	return app.IssueLine{ProductID: product, Quantity: money.Quantity{Decimal: decimal.RequireFromString(quantity)}}
}

func sale(lines ...app.IssueLine) app.Issue {
	return app.Issue{
		CompanyID: ids.DefaultCompanyID, Date: today, SourceType: "sale", SourceID: uuid.New(),
		Description: "Penjualan", Lines: lines,
	}
}

func issue(pool *pgxpool.Pool, in app.Issue) (issued app.Issued, err error) {
	err = db.WithTx(context.Background(), pool, func(ctx context.Context, tx pgx.Tx) error {
		issued, err = app.ReserveAndIssue(ctx, tx, in, nil)
		return err
	})
	return issued, err
}

func mustReceive(t *testing.T, pool *pgxpool.Pool, lines ...domain.ReceiptLine) {
	t.Helper()
	if _, err := receive(pool, goodsReceipt(lines...)); err != nil {
		t.Fatalf("receive: %v", err)
	}
}

const onHand = `SELECT concat_ws('/', sum(quantity), sum(value_amount)) FROM stock_movements`

// The worked example of docs/modules/inventory.md.
func TestReserveAndIssue_TakesFirstExpiredFirstAndPostsTheCost(t *testing.T) {
	pool := testutil.NewDatabase(t)
	product := newProduct(t, pool, "OBT-0500", true)
	// Batch C was received while it could still be sold.
	old := goodsReceipt(line(product, "50", "20000", "C", "2026-11-30"))
	old.Date = time.Date(2026, 6, 1, 0, 0, 0, 0, time.UTC)
	if _, err := receive(pool, old); err != nil {
		t.Fatalf("receive: %v", err)
	}
	mustReceive(t, pool,
		line(product, "200", "110000", "B", "2027-09-30"),
		line(product, "100", "50000", "A", "2027-03-31"))

	_, err := issue(pool, sale(take(product, "310")))
	var short *domain.Error
	if !errors.Is(err, domain.ErrInsufficientStock) || !errors.As(err, &short) || short.Detail()["productId"] != product.String() {
		t.Fatalf("310 of 300 sellable: error = %v", err)
	}

	in := sale(take(product, "130"))
	issued, err := issue(pool, in)
	if err != nil {
		t.Fatalf("issue: %v", err)
	}
	moved := query(t, pool, `
		SELECT string_agg(concat_ws(' ', b.batch_number, m.quantity, m.value_amount), ', ' ORDER BY b.batch_number)
		FROM stock_movements m JOIN stock_batches b ON b.id = m.batch_id
		WHERE m.source_id = $1 AND m.reason = 'issue'`, in.SourceID)
	if want := "A -100.0000 -50000.00, B -30.0000 -16500.00"; moved != want {
		t.Errorf("movements = %q, want %q", moved, want)
	}
	journal := query(t, pool, `
		SELECT string_agg(concat_ws(' ', a.system_key, l.debit_amount, l.credit_amount), ', ' ORDER BY l.line_no)
		FROM account_journal_lines l JOIN account_accounts a ON a.id = l.account_id
		WHERE l.journal_entry_id = $1`, issued.Journal.ID)
	if want := "cost_of_goods_sold 66500.00 0.00, inventory 0.00 66500.00"; journal != want {
		t.Errorf("journal = %q, want %q", journal, want)
	}
}

func TestReserveAndIssue_LinesOfOneProductShareTheStock(t *testing.T) {
	pool := testutil.NewDatabase(t)
	product := newProduct(t, pool, "OBT-0501", true)
	other := newProduct(t, pool, "OBT-0502", false)
	mustReceive(t, pool, line(product, "30", "10000", "A", "2027-01-01"), line(other, "5", "500", "", ""))

	// The third line finds too little, so nothing at all is taken.
	_, err := issue(pool, sale(take(other, "5"), take(product, "20"), take(product, "11")))
	if !errors.Is(err, domain.ErrInsufficientStock) {
		t.Fatalf("error = %v, want insufficient stock", err)
	}
	if got := query(t, pool, onHand); got != "35.0000/10500.00" {
		t.Fatalf("on hand after a refused sale = %s", got)
	}

	// Three thirds of 10.000,00 leave no cents behind.
	issued, err := issue(pool, sale(take(product, "10"), take(product, "10"), take(product, "10"), take(other, "5")))
	if err != nil {
		t.Fatalf("issue: %v", err)
	}
	if got := issued.Lines[2][0].Value.StringFixed(2); got != "3333.34" {
		t.Errorf("last third = %s, want 3333.34", got)
	}
	if got := query(t, pool, onHand); got != "0.0000/0.00" {
		t.Errorf("on hand = %s, want nothing", got)
	}
}

func TestReserveAndIssue_RejectsAStricterTransaction(t *testing.T) {
	pool := testutil.NewDatabase(t)
	product := newProduct(t, pool, "OBT-0503", true)
	mustReceive(t, pool, line(product, "1", "100", "A", "2027-01-01"))

	err := pgx.BeginTxFunc(context.Background(), pool, pgx.TxOptions{IsoLevel: pgx.RepeatableRead}, func(tx pgx.Tx) error {
		_, err := app.ReserveAndIssue(context.Background(), tx, sale(take(product, "1")), nil)
		return err
	})
	if err == nil || query(t, pool, onHand) != "1.0000/100.00" {
		t.Fatalf("error = %v, want a refusal that takes nothing", err)
	}
}

func TestReserveAndIssue_ConcurrentSalesCannotOversell(t *testing.T) {
	pool := testutil.NewDatabase(t)
	product := newProduct(t, pool, "OBT-0504", true)
	mustReceive(t, pool, line(product, "20", "2000", "A", "2027-01-01"))

	failures := make([]error, 10)
	start := make(chan struct{})
	var wg sync.WaitGroup
	for i := range failures {
		wg.Go(func() {
			<-start
			_, failures[i] = issue(pool, sale(take(product, "3")))
		})
	}
	close(start)
	wg.Wait()

	sold := 0
	for _, err := range failures {
		switch {
		case err == nil:
			sold++
		case !errors.Is(err, domain.ErrInsufficientStock):
			t.Errorf("error = %v, want insufficient stock", err)
		}
	}
	if got := query(t, pool, onHand); sold != 6 || got != "2.0000/200.00" {
		t.Fatalf("sold = %d, on hand = %s; want 6 and 2.0000/200.00", sold, got)
	}
}

// The race, forced: the second sale starts while the first has taken the stock
// but not committed. It must wait and then see what is left.
func TestReserveAndIssue_WaitsForTheSaleBefore(t *testing.T) {
	pool := testutil.NewDatabase(t)
	ctx := context.Background()
	product := newProduct(t, pool, "OBT-0505", true)
	mustReceive(t, pool, line(product, "20", "2000", "A", "2027-01-01"))

	first, err := pool.Begin(ctx)
	if err != nil {
		t.Fatalf("begin: %v", err)
	}
	defer func() { _ = first.Rollback(ctx) }()
	if _, err := app.ReserveAndIssue(ctx, first, sale(take(product, "15")), nil); err != nil {
		t.Fatalf("first sale: %v", err)
	}

	second := make(chan error, 1)
	go func() {
		_, err := issue(pool, sale(take(product, "15")))
		second <- err
	}()
	waitForLock(t, pool)
	if err := first.Commit(ctx); err != nil {
		t.Fatalf("commit: %v", err)
	}

	if err := <-second; !errors.Is(err, domain.ErrInsufficientStock) {
		t.Fatalf("second sale: error = %v, want insufficient stock", err)
	}
}

// waitForLock returns once another connection is waiting for a lock.
func waitForLock(t *testing.T, pool *pgxpool.Pool) {
	t.Helper()
	deadline := time.Now().Add(10 * time.Second)
	for query(t, pool, `SELECT count(*)::text FROM pg_stat_activity
		WHERE datname = current_database() AND wait_event_type = 'Lock'`) == "0" {
		if time.Now().After(deadline) {
			t.Fatal("nothing waited for the lock")
		}
		time.Sleep(10 * time.Millisecond)
	}
}
