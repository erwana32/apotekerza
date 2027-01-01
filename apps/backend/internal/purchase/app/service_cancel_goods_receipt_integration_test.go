//go:build integration

package app_test

import (
	"context"
	"errors"
	"sync"
	"testing"

	"github.com/google/uuid"

	"github.com/erwana32/apotekerza/internal/inventory"
	"github.com/erwana32/apotekerza/internal/platform/ids"
	"github.com/erwana32/apotekerza/internal/purchase/app"
	"github.com/erwana32/apotekerza/internal/purchase/domain"
)

func (f fixture) cancel(receiptID uuid.UUID, reason string) error {
	return f.service.CancelGoodsReceipt(context.Background(),
		app.Actor{CompanyID: ids.DefaultCompanyID}, receiptID, reason)
}

// The stock on hand, then the balance of every account that has lines.
const books = `SELECT concat_ws(' ',
	(SELECT concat_ws('/', sum(quantity), sum(value_amount)) FROM stock_movements),
	(SELECT string_agg(concat_ws('=', system_key, balance), ' ' ORDER BY system_key) FROM (
		SELECT a.system_key, sum(l.debit_amount - l.credit_amount) AS balance
		FROM account_journal_lines l JOIN account_accounts a ON a.id = l.account_id
		GROUP BY a.system_key) accounts))`

func TestCancelGoodsReceipt_ReversesStockAndLedger(t *testing.T) {
	cases := []struct {
		method  domain.PaymentMethod
		other   string
		journal string
	}{
		{domain.PaymentCredit, "accounts_payable", "2027-01-01 accounts_payable 210000.00"},
		{domain.PaymentCash, "cash", "2027-01-01 cash 210000.00"},
	}
	for _, c := range cases {
		t.Run(string(c.method), func(t *testing.T) {
			f := newFixture(t)
			input := f.receipt()
			input.PaymentMethod = c.method
			if c.method == domain.PaymentCash {
				input.TermDays = 0
			}
			received, err := f.receive(input)
			if err != nil {
				t.Fatalf("receive: %v", err)
			}
			if err := f.cancel(received.ID, "  Salah pemasok "); err != nil {
				t.Fatalf("cancel: %v", err)
			}

			if got, want := f.query(t, books), "0.0000/0.00 "+c.other+"=0.00 inventory=0.00"; got != want {
				t.Errorf("books = %q, want %q", got, want)
			}
			// The reversing journal, dated today in Jakarta.
			journal := f.query(t, `SELECT concat_ws(' ', e.entry_date, a.system_key, l.debit_amount)
				FROM account_journal_entries e
				JOIN account_journal_lines l ON l.journal_entry_id = e.id AND l.debit_amount > 0
				JOIN account_accounts a ON a.id = l.account_id
				WHERE e.reverses_entry_id IS NOT NULL
					AND e.description LIKE 'Pembatalan penerimaan barang PB/%'`)
			if journal != c.journal {
				t.Errorf("journal = %q, want %q", journal, c.journal)
			}
			record, err := f.service.GetGoodsReceipt(context.Background(), ids.DefaultCompanyID, received.ID)
			if err != nil {
				t.Fatalf("get: %v", err)
			}
			if record.Status != domain.StatusCancelled || record.CancelledAt == nil ||
				record.CancelReason == nil || *record.CancelReason != "Salah pemasok" {
				t.Errorf("record = %+v", record)
			}
			last := f.audit.events[len(f.audit.events)-1]
			if len(f.audit.events) != 2 || last.Action != domain.ActionCancel || *last.EntityID != received.ID {
				t.Errorf("audit = %+v", f.audit.events)
			}
		})
	}
}

// rows counts what a cancellation would write, and the cancelled receipts.
const rows = `SELECT concat_ws('/', (SELECT count(*) FROM stock_movements),
	(SELECT count(*) FROM account_journal_entries),
	(SELECT count(*) FROM purchase_goods_receipts WHERE status = 'cancelled'))`

func TestCancelGoodsReceipt_RejectsAndWritesNothing(t *testing.T) {
	f := newFixture(t)
	received, err := f.receive(f.receipt())
	if err != nil {
		t.Fatalf("receive: %v", err)
	}
	refuse := func(name string, err, want error) {
		t.Helper()
		if !errors.Is(err, want) {
			t.Errorf("%s: error = %v, want %v", name, err, want)
		}
		if got := f.query(t, rows); got != "2/1/0" {
			t.Errorf("%s: rows = %s, want 2/1/0", name, got)
		}
	}
	refuse("unknown receipt", f.cancel(uuid.New(), "Salah"), domain.ErrGoodsReceiptNotFound)
	refuse("another company", f.service.CancelGoodsReceipt(context.Background(),
		app.Actor{CompanyID: uuid.New()}, received.ID, "Salah"), domain.ErrGoodsReceiptNotFound)
	refuse("no reason", f.cancel(received.ID, "  "), domain.ErrValidation("", ""))
	f.audit.err = errors.New("audit down")
	refuse("audit fails", f.cancel(received.ID, "Salah"), f.audit.err)
	f.audit.err = nil

	// One piece of product A was sold.
	f.exec(t, `INSERT INTO stock_movements (id, company_id, warehouse_id, product_id, batch_id, quantity,
			batch_unit_cost, value_amount, reason, movement_date, source_type, source_id)
		SELECT gen_random_uuid(), company_id, warehouse_id, product_id, batch_id, -1,
			batch_unit_cost, -batch_unit_cost, 'issue', movement_date, 'sale', gen_random_uuid()
		FROM stock_movements WHERE product_id = $1`, f.productA)
	if err := f.cancel(received.ID, "Salah"); !errors.Is(err, inventory.ErrStockAlreadyUsed) {
		t.Errorf("used stock: error = %v, want STOCK_ALREADY_USED", err)
	}
	if got := f.query(t, rows); got != "3/1/0" {
		t.Errorf("used stock: rows = %s, want 3/1/0", got)
	}
}

func TestCancelGoodsReceipt_HappensOnceWhenRequestedTwiceAtOnce(t *testing.T) {
	f := newFixture(t)
	received, err := f.receive(f.receipt())
	if err != nil {
		t.Fatalf("receive: %v", err)
	}
	failures := make([]error, 5)
	start := make(chan struct{})
	var wg sync.WaitGroup
	for i := range failures {
		wg.Go(func() {
			<-start
			failures[i] = f.cancel(received.ID, "Salah")
		})
	}
	close(start)
	wg.Wait()

	done := 0
	for _, err := range failures {
		switch {
		case err == nil:
			done++
		case !errors.Is(err, domain.ErrGoodsReceiptAlreadyCancelled):
			t.Errorf("error = %v, want already cancelled", err)
		}
	}
	if got := f.query(t, rows); done != 1 || got != "4/2/1" {
		t.Fatalf("cancelled %d times, rows = %s; want once and 4/2/1", done, got)
	}
}
