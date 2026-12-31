//go:build integration

package app_test

import (
	"context"
	"errors"
	"os"
	"testing"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/shopspring/decimal"

	"github.com/erwana32/apotekerza/internal/finance"
	"github.com/erwana32/apotekerza/internal/inventory/app"
	"github.com/erwana32/apotekerza/internal/inventory/domain"
	"github.com/erwana32/apotekerza/internal/platform/db"
	"github.com/erwana32/apotekerza/internal/platform/ids"
	"github.com/erwana32/apotekerza/internal/platform/money"
	"github.com/erwana32/apotekerza/internal/platform/testutil"
)

func TestMain(m *testing.M) { os.Exit(testutil.RunMain(m)) }

var today = time.Date(2026, 12, 31, 0, 0, 0, 0, time.UTC)

func newProduct(t *testing.T, pool *pgxpool.Pool, code string, tracksBatch bool) uuid.UUID {
	t.Helper()
	id := uuid.New()
	if _, err := pool.Exec(context.Background(), `
		INSERT INTO ms_products (id, code, name, product_type, drug_class, tracks_batch)
		VALUES ($1, $2, 'Obat Uji', 'drug', 'otc', $3)`, id, code, tracksBatch); err != nil {
		t.Fatalf("insert product: %v", err)
	}
	return id
}

func line(product uuid.UUID, quantity, value, batch, expiry string) domain.ReceiptLine {
	l := domain.ReceiptLine{
		ProductID:   product,
		Quantity:    money.Quantity{Decimal: decimal.RequireFromString(quantity)},
		TotalValue:  money.Money{Decimal: decimal.RequireFromString(value)},
		BatchNumber: batch,
	}
	if expiry != "" {
		date, err := time.Parse(time.DateOnly, expiry)
		if err != nil {
			panic(err)
		}
		l.ExpiryDate = &date
	}
	return l
}

func goodsReceipt(lines ...domain.ReceiptLine) app.Receipt {
	return app.Receipt{
		CompanyID: ids.DefaultCompanyID, Date: today, SourceType: "goods_receipt", SourceID: uuid.New(),
		Description: "Penerimaan barang", CreditAccount: finance.AccountsPayable, Lines: lines,
	}
}

func receive(pool *pgxpool.Pool, receipt app.Receipt) (received app.Received, err error) {
	err = db.WithTx(context.Background(), pool, func(ctx context.Context, tx pgx.Tx) error {
		received, err = app.Receive(ctx, tx, receipt, nil)
		return err
	})
	return received, err
}

func query(t *testing.T, pool *pgxpool.Pool, sql string, args ...any) (got string) {
	t.Helper()
	if err := pool.QueryRow(context.Background(), sql, args...).Scan(&got); err != nil {
		t.Fatalf("query: %v", err)
	}
	return got
}

const rowsWritten = `SELECT concat_ws('/', (SELECT count(*) FROM stock_batches),
	(SELECT count(*) FROM stock_movements), (SELECT count(*) FROM account_journal_entries))`

func TestReceive_WritesBatchesMovementsAndOneJournal(t *testing.T) {
	pool := testutil.NewDatabase(t)
	product := newProduct(t, pool, "OBT-0400", true)
	receipt := goodsReceipt(
		line(product, "100", "50000", "A", "2027-03-31"),
		line(product, "30", "10000", "B", "2026-12-31"), // expires today, still accepted
	)

	received, err := receive(pool, receipt)
	if err != nil {
		t.Fatalf("receive: %v", err)
	}
	if len(received.BatchIDs) != 2 || received.Journal == nil {
		t.Fatalf("received = %+v", received)
	}

	stock := query(t, pool, `
		SELECT string_agg(concat_ws(' ', b.batch_number, b.expiry_date, m.quantity, m.batch_unit_cost,
			m.value_amount, m.reason, m.movement_date, w.is_default, m.source_type, m.source_id = $1),
			', ' ORDER BY b.batch_number)
		FROM stock_movements m
		JOIN stock_batches b ON b.id = m.batch_id
		JOIN ms_warehouses w ON w.id = m.warehouse_id`, receipt.SourceID)
	want := "A 2027-03-31 100.0000 500.000000 50000.00 receipt 2026-12-31 t goods_receipt t, " +
		"B 2026-12-31 30.0000 333.333333 10000.00 receipt 2026-12-31 t goods_receipt t"
	if stock != want {
		t.Errorf("stock = %q, want %q", stock, want)
	}

	journal := query(t, pool, `
		SELECT string_agg(concat_ws(' ', a.system_key, l.debit_amount, l.credit_amount), ', ' ORDER BY l.line_no)
		FROM account_journal_entries e
		JOIN account_journal_lines l ON l.journal_entry_id = e.id
		JOIN account_accounts a ON a.id = l.account_id
		WHERE e.id = $1 AND e.source_id = $2`, received.Journal.ID, receipt.SourceID)
	if want := "inventory 60000.00 0.00, accounts_payable 0.00 60000.00"; journal != want {
		t.Errorf("journal = %q, want %q", journal, want)
	}
}

func TestReceive_GivesAnUntrackedProductAnImplicitBatchPerReceipt(t *testing.T) {
	pool := testutil.NewDatabase(t)
	product := newProduct(t, pool, "OBT-0401", false)
	for range 2 {
		if _, err := receive(pool, goodsReceipt(line(product, "10", "1000", "", ""))); err != nil {
			t.Fatalf("receive: %v", err)
		}
	}
	got := query(t, pool, `SELECT concat_ws('/', count(*), count(batch_number), count(expiry_date)) FROM stock_batches`)
	if got != "2/0/0" {
		t.Errorf("batches/numbers/expiries = %s, want 2/0/0", got)
	}
}

func TestReceive_PostsNoJournalForGoodsWorthNothing(t *testing.T) {
	pool := testutil.NewDatabase(t)
	product := newProduct(t, pool, "OBT-0402", true)

	received, err := receive(pool, goodsReceipt(line(product, "5", "0", "BONUS", "2027-01-01")))
	if err != nil {
		t.Fatalf("receive: %v", err)
	}
	if got := query(t, pool, rowsWritten); received.Journal != nil || got != "1/1/0" {
		t.Errorf("journal = %v, rows = %s; want none and 1/1/0", received.Journal, got)
	}
}

func TestReceive_RejectsAndWritesNothing(t *testing.T) {
	pool := testutil.NewDatabase(t)
	tracked := newProduct(t, pool, "OBT-0403", true)
	untracked := newProduct(t, pool, "OBT-0404", false)
	good := line(tracked, "1", "100", "A", "2027-01-01")

	cases := []struct {
		name string
		bad  domain.ReceiptLine
		want error
	}{
		{"no batch number", line(tracked, "1", "100", "", "2027-01-01"), domain.ErrBatchRequired},
		{"no expiry date", line(tracked, "1", "100", "A", ""), domain.ErrExpiryRequired},
		{"expired yesterday", line(tracked, "1", "100", "A", "2026-12-30"), domain.ErrBatchExpired},
		{"batch on an untracked product", line(untracked, "1", "100", "A", ""), domain.ErrValidation("", "")},
		{"unknown product", line(uuid.New(), "1", "100", "A", "2027-01-01"), domain.ErrProductNotFound},
		{"zero quantity", line(tracked, "0", "100", "A", "2027-01-01"), domain.ErrValidation("", "")},
		{"negative value", line(tracked, "1", "-1", "A", "2027-01-01"), domain.ErrValidation("", "")},
		{"value with three decimals", line(tracked, "1", "1.005", "A", "2027-01-01"), domain.ErrValidation("", "")},
		{"untrimmed batch number", line(tracked, "1", "100", " A", "2027-01-01"), domain.ErrValidation("", "")},
	}
	for _, c := range cases {
		t.Run(c.name, func(t *testing.T) {
			// A good first line must not survive a bad second one.
			if _, err := receive(pool, goodsReceipt(good, c.bad)); !errors.Is(err, c.want) {
				t.Fatalf("error = %v, want %v", err, c.want)
			}
			if got := query(t, pool, rowsWritten); got != "0/0/0" {
				t.Fatalf("rows = %s, want 0/0/0", got)
			}
		})
	}
}

func TestReceive_RollsBackWithTheCaller(t *testing.T) {
	pool := testutil.NewDatabase(t)
	product := newProduct(t, pool, "OBT-0405", true)
	failure := errors.New("the document failed after receiving")

	err := db.WithTx(context.Background(), pool, func(ctx context.Context, tx pgx.Tx) error {
		if _, err := app.Receive(ctx, tx, goodsReceipt(line(product, "1", "100", "A", "2027-01-01")), nil); err != nil {
			return err
		}
		return failure
	})
	if !errors.Is(err, failure) {
		t.Fatalf("error = %v, want the caller's failure", err)
	}
	if got := query(t, pool, rowsWritten); got != "0/0/0" {
		t.Fatalf("rows = %s, want 0/0/0", got)
	}
}

// While a receipt is not committed, nobody may change the product: its first
// movement decides which unit the quantity is in.
func TestReceive_HoldsTheProductAgainstChanges(t *testing.T) {
	pool := testutil.NewDatabase(t)
	ctx := context.Background()
	product := newProduct(t, pool, "OBT-0406", true)

	tx, err := pool.Begin(ctx)
	if err != nil {
		t.Fatalf("begin: %v", err)
	}
	defer func() { _ = tx.Rollback(ctx) }()
	if _, err := app.Receive(ctx, tx, goodsReceipt(line(product, "1", "100", "A", "2027-01-01")), nil); err != nil {
		t.Fatalf("receive: %v", err)
	}

	// The lock masterdata takes before it changes a product.
	_, err = pool.Exec(ctx, `SELECT id FROM ms_products WHERE id = $1 FOR NO KEY UPDATE NOWAIT`, product)
	var pgErr *pgconn.PgError
	if !errors.As(err, &pgErr) || pgErr.Code != "55P03" {
		t.Fatalf("error = %v, want lock_not_available", err)
	}
}
