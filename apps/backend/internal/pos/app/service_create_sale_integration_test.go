//go:build integration

package app_test

import (
	"context"
	"errors"
	"os"
	"sync"
	"testing"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/shopspring/decimal"

	"github.com/erwana32/apotekerza/internal/finance"
	"github.com/erwana32/apotekerza/internal/inventory"
	"github.com/erwana32/apotekerza/internal/platform/clock"
	"github.com/erwana32/apotekerza/internal/platform/db"
	"github.com/erwana32/apotekerza/internal/platform/ids"
	"github.com/erwana32/apotekerza/internal/platform/money"
	"github.com/erwana32/apotekerza/internal/platform/testutil"
	"github.com/erwana32/apotekerza/internal/pos/app"
	"github.com/erwana32/apotekerza/internal/pos/domain"
)

func TestMain(m *testing.M) { os.Exit(testutil.RunMain(m)) }

type auditSpy struct {
	mu     sync.Mutex
	events []app.AuditEvent
	err    error
}

func (a *auditSpy) RecordAuditTx(_ context.Context, _ pgx.Tx, event app.AuditEvent) error {
	a.mu.Lock()
	defer a.mu.Unlock()
	a.events = append(a.events, event)
	return a.err
}

// fixture has one product sold per Strip of 10 tablets at 5.550 or per Tablet at
// 600, with 5 tablets of an earlier batch and 100 of a later one in stock.
type fixture struct {
	pool                   *pgxpool.Pool
	audit                  *auditSpy
	service                *app.Service
	product, strip, tablet uuid.UUID
}

func newFixture(t *testing.T) fixture {
	t.Helper()
	f := fixture{
		pool: testutil.NewDatabase(t), audit: &auditSpy{},
		product: uuid.New(), strip: uuid.New(), tablet: uuid.New(),
	}
	// 18.00 UTC on 1 January is already 2 January in Jakarta.
	f.service = app.NewService(f.pool, f.audit, clock.Fixed(time.Date(2027, 1, 1, 18, 0, 0, 0, time.UTC)))
	f.exec(t, `INSERT INTO ms_units (id, company_id, name) VALUES ($1, $3, 'Strip Jual'), ($2, $3, 'Tablet Jual')`,
		f.strip, f.tablet, ids.DefaultCompanyID)
	f.exec(t, `INSERT INTO ms_products (id, code, name, product_type, drug_class)
		VALUES ($1, 'OBT-1000', 'Obat Uji Kasir', 'drug', 'otc')`, f.product)
	f.exec(t, `INSERT INTO ms_product_units (id, product_id, unit_id, conversion_factor, selling_price_amount)
		VALUES (gen_random_uuid(), $1, $2, 10, 5550), (gen_random_uuid(), $1, $3, 1, 600)`,
		f.product, f.strip, f.tablet)

	line := func(quantity, value, batch string, expiry time.Time) inventory.ReceiptLine {
		return inventory.ReceiptLine{
			ProductID:   f.product,
			Quantity:    money.Quantity{Decimal: decimal.RequireFromString(quantity)},
			TotalValue:  money.Money{Decimal: decimal.RequireFromString(value)},
			BatchNumber: batch, ExpiryDate: &expiry,
		}
	}
	err := db.WithTx(context.Background(), f.pool, func(ctx context.Context, tx pgx.Tx) error {
		_, err := inventory.Receive(ctx, tx, inventory.Receipt{
			CompanyID: ids.DefaultCompanyID, Date: time.Date(2027, 1, 1, 0, 0, 0, 0, time.UTC),
			SourceType: "goods_receipt", SourceID: uuid.New(), Description: "Stok awal uji",
			CreditAccount: finance.AccountsPayable,
			Lines: []inventory.ReceiptLine{
				line("100", "40000", "LATER", time.Date(2028, 1, 1, 0, 0, 0, 0, time.UTC)),
				line("5", "1500", "SOONER", time.Date(2027, 6, 1, 0, 0, 0, 0, time.UTC)),
			},
		}, nil)
		return err
	})
	if err != nil {
		t.Fatalf("receive: %v", err)
	}
	return f
}

func (f fixture) exec(t *testing.T, sql string, args ...any) {
	t.Helper()
	if _, err := f.pool.Exec(context.Background(), sql, args...); err != nil {
		t.Fatalf("exec: %v", err)
	}
}

func (f fixture) query(t *testing.T, sql string) (got string) {
	t.Helper()
	if err := f.pool.QueryRow(context.Background(), sql).Scan(&got); err != nil {
		t.Fatalf("query: %v", err)
	}
	return got
}

func amount(value string) money.Money {
	return money.Money{Decimal: decimal.RequireFromString(value)}
}

func (f fixture) line(unit uuid.UUID, quantity string) domain.LineInput {
	return domain.LineInput{ProductID: f.product, UnitID: unit,
		Quantity: money.Quantity{Decimal: decimal.RequireFromString(quantity)}}
}

// sale is 2 strips and 3 tablets: 11.100 + 1.800 = 12.900.
func (f fixture) sale() domain.NewSale {
	return domain.NewSale{
		ClientRequestID: uuid.New(), ClientCreatedAt: time.Date(2027, 1, 1, 17, 59, 0, 0, time.UTC),
		Lines:    []domain.LineInput{f.line(f.strip, "2"), f.line(f.tablet, "3")},
		Tendered: amount("20000"), ExpectedTotal: amount("12900"),
	}
}

func (f fixture) create(sale domain.NewSale) (app.CreatedSale, error) {
	return f.service.CreateSale(context.Background(), app.Actor{CompanyID: ids.DefaultCompanyID}, sale)
}

// written counts sales, lines, payments, movements, journals, and counters.
const written = `SELECT concat_ws('/', (SELECT count(*) FROM pos_sales), (SELECT count(*) FROM pos_sale_lines),
	(SELECT count(*) FROM pos_sale_payments), (SELECT count(*) FROM stock_movements),
	(SELECT count(*) FROM account_journal_entries), (SELECT count(*) FROM pos_sale_sequences))`

// before is what the fixture's receipt alone wrote.
const before = "0/0/0/2/1/0"

func TestCreateSale_PostsSaleStockAndJournals(t *testing.T) {
	f := newFixture(t)
	created, err := f.create(f.sale())
	if err != nil {
		t.Fatalf("create: %v", err)
	}
	sale, err := f.service.GetSale(context.Background(), ids.DefaultCompanyID, created.ID)
	if err != nil {
		t.Fatalf("get: %v", err)
	}
	got := sale.DocumentNumber + " " + sale.SaleDate.Format(time.DateOnly) + " " + sale.Total.StringFixed(2) +
		" " + sale.Subtotal.StringFixed(2) + " " + sale.Tax.StringFixed(2) + " " + sale.Change.StringFixed(2)
	if want := "PJ/2027/01/00001 2027-01-02 12900.00 12900.00 0.00 7100.00"; got != want {
		t.Errorf("sale = %q, want %q", got, want)
	}

	// 20 tablets: the 5 that expire sooner (1.500) and 15 later ones (6.000).
	// Then 3 later ones (1.200).
	lines := f.query(t, `SELECT string_agg(concat_ws(' ', quantity, base_quantity, total_amount, cost_amount,
		is_tax_inclusive), ', ' ORDER BY line_no) FROM pos_sale_lines`)
	if want := "2.0000 20.0000 11100.00 7500.00 t, 3.0000 3.0000 1800.00 1200.00 t"; lines != want {
		t.Errorf("lines = %q, want %q", lines, want)
	}
	stock := f.query(t, `SELECT concat_ws('/', sum(quantity), sum(value_amount)) FROM stock_movements`)
	if stock != "82.0000/32800.00" {
		t.Errorf("stock left = %s", stock)
	}
	balances := f.query(t, `SELECT string_agg(concat_ws('=', system_key, balance), ' ' ORDER BY system_key) FROM (
		SELECT a.system_key, sum(l.debit_amount - l.credit_amount) AS balance
		FROM account_journal_lines l JOIN account_accounts a ON a.id = l.account_id
		JOIN account_journal_entries e ON e.id = l.journal_entry_id AND e.source_type = 'sale'
		GROUP BY a.system_key) accounts`)
	if want := "cash=12900.00 cost_of_goods_sold=8700.00 inventory=-8700.00 sales_revenue=-12900.00"; balances != want {
		t.Errorf("sale journals = %q, want %q", balances, want)
	}
	if len(f.audit.events) != 1 || *f.audit.events[0].EntityID != created.ID {
		t.Errorf("audit = %+v", f.audit.events)
	}
}

func TestCreateSale_AnswersARepeatWithTheFirstSale(t *testing.T) {
	f := newFixture(t)
	input := f.sale()
	results := make([]app.CreatedSale, 5)
	start := make(chan struct{})
	var wg sync.WaitGroup
	for i := range results {
		wg.Go(func() {
			<-start
			var err error
			if results[i], err = f.create(input); err != nil {
				t.Errorf("create: %v", err)
			}
		})
	}
	close(start)
	wg.Wait()

	replayed := 0
	for _, result := range results {
		if result.ID != results[0].ID {
			t.Fatalf("two sales: %+v", results)
		}
		if result.Replayed {
			replayed++
		}
	}
	if got := f.query(t, written); replayed != 4 || got != "1/2/1/5/3/1" {
		t.Fatalf("replayed = %d, rows = %s; want 4 and 1/2/1/5/3/1", replayed, got)
	}
}

func TestCreateSale_RejectsAndWritesNothing(t *testing.T) {
	f := newFixture(t)
	change := func(edit func(*domain.NewSale)) domain.NewSale {
		sale := f.sale()
		edit(&sale)
		return sale
	}
	refuse := func(name string, input domain.NewSale, want error) {
		t.Helper()
		if _, err := f.create(input); !errors.Is(err, want) {
			t.Errorf("%s: error = %v, want %v", name, err, want)
		}
		if got := f.query(t, written); got != before {
			t.Errorf("%s: rows = %s, want %s", name, got, before)
		}
	}
	refuse("price changed", change(func(s *domain.NewSale) { s.ExpectedTotal = amount("12000") }), domain.ErrPriceChanged)
	refuse("too little money", change(func(s *domain.NewSale) { s.Tendered = amount("12899") }), domain.ErrPaymentInsufficient)
	refuse("unknown unit", change(func(s *domain.NewSale) { s.Lines[0].UnitID = uuid.New() }), domain.ErrValidation("", ""))
	refuse("unknown product", change(func(s *domain.NewSale) { s.Lines[0].ProductID = uuid.New() }), domain.ErrProductNotFound)
	refuse("more than in stock", change(func(s *domain.NewSale) {
		s.Lines = []domain.LineInput{f.line(f.tablet, "106")}
		s.Tendered, s.ExpectedTotal = amount("100000"), amount("63600")
	}), inventory.ErrInsufficientStock)
	f.audit.err = errors.New("audit down")
	refuse("audit fails", f.sale(), f.audit.err)
	f.audit.err = nil

	f.exec(t, `UPDATE ms_products SET requires_prescription = true`)
	refuse("needs a prescription", f.sale(), domain.ErrPrescriptionRequired)
	f.exec(t, `UPDATE ms_products SET requires_prescription = false, drug_class = 'narcotic'`)
	refuse("narcotic", f.sale(), domain.ErrPrescriptionRequired)
	f.exec(t, `UPDATE ms_products SET drug_class = 'otc', is_sold = false`)
	refuse("not sold", f.sale(), domain.ErrProductNotSold)
}

func TestPreviewSale_PricesAndShowsStockWithoutWriting(t *testing.T) {
	f := newFixture(t)
	preview, err := f.service.PreviewSale(context.Background(), ids.DefaultCompanyID, f.sale().Lines)
	if err != nil {
		t.Fatalf("preview: %v", err)
	}
	first := preview.Lines[0]
	got := preview.Total.StringFixed(2) + " " + first.UnitPrice.StringFixed(2) + " " + first.Available.StringFixed(4) +
		" " + first.BaseUnitName + " " + first.Blocked
	if want := "12900.00 5550.00 105.0000 Tablet Jual "; got != want || first.ConversionFactor != 10 {
		t.Errorf("preview = %q (factor %d), want %q", got, first.ConversionFactor, want)
	}
	if got := f.query(t, written); got != before {
		t.Errorf("rows = %s, want %s", got, before)
	}

	f.exec(t, `UPDATE ms_products SET drug_class = 'prescription'`)
	preview, err = f.service.PreviewSale(context.Background(), ids.DefaultCompanyID, f.sale().Lines)
	if err != nil || preview.Lines[0].Blocked != domain.BlockedPrescription {
		t.Errorf("blocked = %+v, %v", preview.Lines, err)
	}
}
