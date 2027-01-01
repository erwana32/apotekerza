//go:build integration

package app_test

import (
	"context"
	"errors"
	"testing"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/erwana32/apotekerza/internal/finance"
	"github.com/erwana32/apotekerza/internal/inventory/app"
	"github.com/erwana32/apotekerza/internal/inventory/domain"
	"github.com/erwana32/apotekerza/internal/platform/db"
	"github.com/erwana32/apotekerza/internal/platform/ids"
	"github.com/erwana32/apotekerza/internal/platform/testutil"
)

func reversalOf(receipt app.Receipt) app.Reversal {
	return app.Reversal{
		CompanyID: ids.DefaultCompanyID, Date: today.AddDate(0, 0, 2),
		SourceType: receipt.SourceType, SourceID: receipt.SourceID, Description: "Pembatalan penerimaan barang",
	}
}

func reverse(pool *pgxpool.Pool, in app.Reversal) (reversed app.Reversed, err error) {
	err = db.WithTx(context.Background(), pool, func(ctx context.Context, tx pgx.Tx) error {
		reversed, err = app.ReverseReceipt(ctx, tx, in, nil)
		return err
	})
	return reversed, err
}

func TestReverseReceipt_TakesTheStockOutAndReversesTheJournal(t *testing.T) {
	cases := []struct {
		name    string
		account finance.SystemKey
		journal string
	}{
		{"on credit", finance.AccountsPayable, "inventory 0.00 161000.00, accounts_payable 161000.00 0.00"},
		{"paid in cash", finance.Cash, "inventory 0.00 161000.00, cash 161000.00 0.00"},
	}
	for _, c := range cases {
		t.Run(c.name, func(t *testing.T) {
			pool := testutil.NewDatabase(t)
			product := newProduct(t, pool, "OBT-0600", true)
			other := newProduct(t, pool, "OBT-0601", false)
			kept := goodsReceipt(line(product, "7", "7000", "K", "2027-05-31"))
			if _, err := receive(pool, kept); err != nil {
				t.Fatalf("receive: %v", err)
			}
			receipt := goodsReceipt(line(product, "100", "50000", "A", "2027-03-31"), line(other, "200", "111000", "", ""))
			receipt.CreditAccount = c.account
			received, err := receive(pool, receipt)
			if err != nil {
				t.Fatalf("receive: %v", err)
			}

			reversed, err := reverse(pool, reversalOf(receipt))
			if err != nil {
				t.Fatalf("reverse: %v", err)
			}

			movements := query(t, pool, `
				SELECT string_agg(concat_ws(' ', m.quantity, m.value_amount, m.movement_date,
					m.warehouse_id = o.warehouse_id, m.batch_id = o.batch_id), ', ' ORDER BY m.quantity DESC)
				FROM stock_movements m JOIN stock_movements o ON o.id = m.reverses_movement_id
				WHERE m.source_id = $1 AND m.reason = 'receipt_reversal'`, receipt.SourceID)
			want := "-100.0000 -50000.00 2027-01-02 t t, -200.0000 -111000.00 2027-01-02 t t"
			if movements != want {
				t.Errorf("movements = %q, want %q", movements, want)
			}
			if got := query(t, pool, onHand); got != "7.0000/7000.00" {
				t.Errorf("on hand = %s, want only the other receipt", got)
			}
			journal := query(t, pool, `
				SELECT string_agg(concat_ws(' ', a.system_key, l.debit_amount, l.credit_amount), ', ' ORDER BY l.line_no)
				FROM account_journal_entries e
				JOIN account_journal_lines l ON l.journal_entry_id = e.id
				JOIN account_accounts a ON a.id = l.account_id
				WHERE e.id = $1 AND e.reverses_entry_id = $2 AND e.entry_date = '2027-01-02'`,
				reversed.Journal.ID, received.Journal.ID)
			if journal != c.journal {
				t.Errorf("journal = %q, want %q", journal, c.journal)
			}
			if _, err := issue(pool, sale(take(other, "1"))); !errors.Is(err, domain.ErrInsufficientStock) {
				t.Errorf("sale after the reversal: error = %v, want INSUFFICIENT_STOCK", err)
			}
		})
	}
}

func TestReverseReceipt_PostsNoJournalForGoodsWorthNothing(t *testing.T) {
	pool := testutil.NewDatabase(t)
	product := newProduct(t, pool, "OBT-0602", true)
	receipt := goodsReceipt(line(product, "5", "0", "BONUS", "2027-03-31"))
	if _, err := receive(pool, receipt); err != nil {
		t.Fatalf("receive: %v", err)
	}
	reversed, err := reverse(pool, reversalOf(receipt))
	if err != nil {
		t.Fatalf("reverse: %v", err)
	}
	if got := query(t, pool, rowsWritten); reversed.Journal != nil || got != "1/2/0" {
		t.Errorf("journal = %v, rows = %s; want none and 1/2/0", reversed.Journal, got)
	}
}

func TestReverseReceipt_RejectsAndWritesNothing(t *testing.T) {
	pool := testutil.NewDatabase(t)
	product := newProduct(t, pool, "OBT-0603", true)
	unused := newProduct(t, pool, "OBT-0604", true)
	used := goodsReceipt(line(unused, "10", "1000", "U", "2027-03-31"), line(product, "10", "1000", "A", "2027-03-31"))
	reversed := goodsReceipt(line(unused, "3", "300", "R", "2027-09-30"))
	for _, receipt := range []app.Receipt{used, reversed} {
		if _, err := receive(pool, receipt); err != nil {
			t.Fatalf("receive: %v", err)
		}
	}
	if _, err := issue(pool, sale(take(product, "1"))); err != nil {
		t.Fatalf("issue: %v", err)
	}
	if _, err := reverse(pool, reversalOf(reversed)); err != nil {
		t.Fatalf("reverse: %v", err)
	}
	before := query(t, pool, rowsWritten)

	early := reversalOf(used)
	early.Date = today.AddDate(0, 0, -1)
	cases := []struct {
		name string
		in   app.Reversal
		want error
	}{
		{"one tablet was sold", reversalOf(used), domain.ErrStockAlreadyUsed},
		{"reversed before", reversalOf(reversed), domain.ErrStockAlreadyUsed},
		{"unknown document", reversalOf(goodsReceipt()), domain.ErrValidation("", "")},
		{"dated before the receipt", early, domain.ErrValidation("", "")},
	}
	for _, c := range cases {
		t.Run(c.name, func(t *testing.T) {
			if _, err := reverse(pool, c.in); !errors.Is(err, c.want) {
				t.Fatalf("error = %v, want %v", err, c.want)
			}
			if got := query(t, pool, rowsWritten); got != before {
				t.Fatalf("rows = %s, want %s", got, before)
			}
		})
	}
	var short *domain.Error
	if _, err := reverse(pool, reversalOf(used)); !errors.As(err, &short) || short.Detail()["productId"] != product.String() {
		t.Errorf("error = %v, want it to name the product that was sold", err)
	}
}

// A sale that is not committed yet holds the batch: the reversal waits for it and
// then sees that the stock was used.
func TestReverseReceipt_WaitsForAnUncommittedIssue(t *testing.T) {
	pool := testutil.NewDatabase(t)
	ctx := context.Background()
	product := newProduct(t, pool, "OBT-0605", true)
	receipt := goodsReceipt(line(product, "10", "1000", "A", "2027-03-31"))
	if _, err := receive(pool, receipt); err != nil {
		t.Fatalf("receive: %v", err)
	}
	tx, err := pool.Begin(ctx)
	if err != nil {
		t.Fatalf("begin: %v", err)
	}
	defer func() { _ = tx.Rollback(ctx) }()
	if _, err := app.ReserveAndIssue(ctx, tx, sale(take(product, "1")), nil); err != nil {
		t.Fatalf("issue: %v", err)
	}

	done := make(chan error, 1)
	go func() {
		_, err := reverse(pool, reversalOf(receipt))
		done <- err
	}()
	waitForLock(t, pool)
	if err := tx.Commit(ctx); err != nil {
		t.Fatalf("commit: %v", err)
	}
	if err := <-done; !errors.Is(err, domain.ErrStockAlreadyUsed) {
		t.Fatalf("error = %v, want STOCK_ALREADY_USED", err)
	}
}

// The other order: a sale that starts during a cancellation finds nothing left.
func TestReverseReceipt_MakesALaterSaleWait(t *testing.T) {
	pool := testutil.NewDatabase(t)
	ctx := context.Background()
	product := newProduct(t, pool, "OBT-0606", true)
	receipt := goodsReceipt(line(product, "10", "1000", "A", "2027-03-31"))
	if _, err := receive(pool, receipt); err != nil {
		t.Fatalf("receive: %v", err)
	}
	tx, err := pool.Begin(ctx)
	if err != nil {
		t.Fatalf("begin: %v", err)
	}
	defer func() { _ = tx.Rollback(ctx) }()
	if _, err := app.ReverseReceipt(ctx, tx, reversalOf(receipt), nil); err != nil {
		t.Fatalf("reverse: %v", err)
	}

	done := make(chan error, 1)
	go func() {
		_, err := issue(pool, sale(take(product, "1")))
		done <- err
	}()
	waitForLock(t, pool)
	if err := tx.Commit(ctx); err != nil {
		t.Fatalf("commit: %v", err)
	}
	if err := <-done; !errors.Is(err, domain.ErrInsufficientStock) {
		t.Fatalf("error = %v, want INSUFFICIENT_STOCK", err)
	}
}

// The database itself refuses a second or a positive reversal, whoever writes.
func TestStockMovements_GuardReversals(t *testing.T) {
	pool := testutil.NewDatabase(t)
	product := newProduct(t, pool, "OBT-0607", true)
	receipt := goodsReceipt(line(product, "10", "1000", "A", "2027-03-31"))
	if _, err := receive(pool, receipt); err != nil {
		t.Fatalf("receive: %v", err)
	}
	const copyOfReceipt = `
		INSERT INTO stock_movements (id, company_id, warehouse_id, product_id, batch_id, quantity,
			batch_unit_cost, value_amount, reason, movement_date, source_type, source_id, reverses_movement_id)
		SELECT gen_random_uuid(), company_id, warehouse_id, product_id, batch_id, $1::numeric,
			batch_unit_cost, 0, $2, movement_date, source_type, source_id, CASE WHEN $3 THEN id END
		FROM stock_movements WHERE reason = 'receipt'`
	cases := []struct {
		quantity, reason string
		linked           bool
		constraint       string
	}{
		{"1", "receipt_reversal", true, "stock_movements_quantity_direction"},
		{"-1", "receipt_reversal", false, "stock_movements_reverses_movement_id_reversal_only"},
		{"-1", "issue", true, "stock_movements_reverses_movement_id_reversal_only"},
	}
	for _, c := range cases {
		_, err := pool.Exec(context.Background(), copyOfReceipt, c.quantity, c.reason, c.linked)
		requireConstraint(t, err, c.constraint)
	}
	if _, err := pool.Exec(context.Background(), copyOfReceipt, "-1", "receipt_reversal", true); err != nil {
		t.Fatalf("first reversal: %v", err)
	}
	_, err := pool.Exec(context.Background(), copyOfReceipt, "-1", "receipt_reversal", true)
	requireConstraint(t, err, "stock_movements_reverses_movement_id_key")
}

func requireConstraint(t *testing.T, err error, name string) {
	t.Helper()
	var pgErr *pgconn.PgError
	if !errors.As(err, &pgErr) || pgErr.ConstraintName != name {
		t.Errorf("error = %v, want a violation of %s", err, name)
	}
}
