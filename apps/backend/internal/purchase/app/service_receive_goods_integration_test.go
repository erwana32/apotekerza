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

	"github.com/erwana32/apotekerza/internal/inventory"
	"github.com/erwana32/apotekerza/internal/platform/clock"
	"github.com/erwana32/apotekerza/internal/platform/ids"
	"github.com/erwana32/apotekerza/internal/platform/money"
	"github.com/erwana32/apotekerza/internal/platform/testutil"
	"github.com/erwana32/apotekerza/internal/purchase/app"
	"github.com/erwana32/apotekerza/internal/purchase/domain"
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

// fixture is a supplier and two batch-tracked products: A is bought per Box of
// 100, B per Strip of 10.
type fixture struct {
	pool                                   *pgxpool.Pool
	audit                                  *auditSpy
	service                                *app.Service
	supplier, productA, productB, box, str uuid.UUID
}

func newFixture(t *testing.T) fixture {
	t.Helper()
	f := fixture{
		pool: testutil.NewDatabase(t), audit: &auditSpy{},
		supplier: uuid.New(), productA: uuid.New(), productB: uuid.New(), box: uuid.New(), str: uuid.New(),
	}
	// 18.00 UTC on 31 December is already 1 January in Jakarta.
	f.service = app.NewService(f.pool, f.audit, clock.Fixed(time.Date(2026, 12, 31, 18, 0, 0, 0, time.UTC)))
	f.exec(t, `INSERT INTO ms_contacts (id, name, is_supplier) VALUES ($1, 'PBF Contoh', true)`, f.supplier)
	f.exec(t, `INSERT INTO ms_units (id, company_id, name) VALUES ($1, $3, 'Dus Uji'), ($2, $3, 'Strip Uji')`,
		f.box, f.str, ids.DefaultCompanyID)
	for i, product := range []uuid.UUID{f.productA, f.productB} {
		f.exec(t, `INSERT INTO ms_products (id, code, name, product_type, drug_class)
			VALUES ($1, $2, 'Obat Uji', 'drug', 'otc')`, product, []string{"OBT-0500", "OBT-0501"}[i])
	}
	f.exec(t, `INSERT INTO ms_product_units (id, product_id, unit_id, conversion_factor, selling_price_amount)
		VALUES (gen_random_uuid(), $1, $3, 100, 0), (gen_random_uuid(), $2, $4, 10, 0)`,
		f.productA, f.productB, f.box, f.str)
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

func line(product, unit uuid.UUID, quantity, price, batch, expiry string) domain.ReceiptLine {
	l := domain.ReceiptLine{
		ProductID: product, UnitID: unit, BatchNumber: batch,
		Quantity:     money.Quantity{Decimal: decimal.RequireFromString(quantity)},
		UnitPrice:    money.Money{Decimal: decimal.RequireFromString(price)},
		DiscountType: domain.DiscountPercent,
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

func (f fixture) receipt() domain.GoodsReceipt {
	return domain.GoodsReceipt{
		SupplierID: f.supplier, SupplierReference: " SJ-001 ", ClientRequestID: uuid.New(), TaxMode: domain.TaxExcluded,
		PaymentMethod: domain.PaymentCredit, TermDays: 30,
		Lines: []domain.ReceiptLine{
			line(f.productA, f.box, "2", "75000", "B-001", "2028-03-31"),
			line(f.productB, f.str, "5", "12000", " K-7 ", "2028-06-30"),
		},
	}
}

func (f fixture) receive(receipt domain.GoodsReceipt) (app.ReceivedGoods, error) {
	return f.service.ReceiveGoods(context.Background(), app.Actor{CompanyID: ids.DefaultCompanyID}, receipt)
}

// written counts receipts, lines, batches, movements, journals, and counters.
const written = `SELECT concat_ws('/', (SELECT count(*) FROM purchase_goods_receipts),
	(SELECT count(*) FROM purchase_goods_receipt_lines), (SELECT count(*) FROM stock_batches),
	(SELECT count(*) FROM stock_movements), (SELECT count(*) FROM account_journal_entries),
	(SELECT count(*) FROM purchase_goods_receipt_sequences))`

func TestReceiveGoods_PostsReceiptStockAndPayableJournal(t *testing.T) {
	f := newFixture(t)
	received, err := f.receive(f.receipt())
	if err != nil {
		t.Fatalf("receive: %v", err)
	}
	if received.DocumentNumber != "PB/2027/01/00001" || received.Replayed {
		t.Fatalf("received = %+v", received)
	}

	checks := map[string]struct{ sql, want string }{
		"header": {
			`SELECT concat_ws(' ', document_number, status, receipt_date, supplier_reference)
			 FROM purchase_goods_receipts`,
			"PB/2027/01/00001 posted 2027-01-01 SJ-001",
		},
		"lines": {
			`SELECT string_agg(concat_ws(' ', l.line_no, l.quantity, l.conversion_factor, l.base_quantity,
				l.total_amount, b.batch_number, b.batch_unit_cost, m.quantity, m.source_type, m.source_id = r.id),
				', ' ORDER BY l.line_no)
			 FROM purchase_goods_receipt_lines l
			 JOIN purchase_goods_receipts r ON r.id = l.goods_receipt_id
			 JOIN stock_batches b ON b.id = l.batch_id
			 JOIN stock_movements m ON m.batch_id = b.id`,
			"1 2.0000 100 200.0000 150000.00 B-001 750.000000 200.0000 goods_receipt t, " +
				"2 5.0000 10 50.0000 60000.00 K-7 1200.000000 50.0000 goods_receipt t",
		},
		"journal": {
			`SELECT e.description || ': ' || string_agg(concat_ws(' ', a.system_key, l.debit_amount, l.credit_amount),
				', ' ORDER BY l.line_no)
			 FROM account_journal_entries e
			 JOIN account_journal_lines l ON l.journal_entry_id = e.id
			 JOIN account_accounts a ON a.id = l.account_id
			 GROUP BY e.id, e.description`,
			"Penerimaan barang PB/2027/01/00001 - PBF Contoh: " +
				"inventory 210000.00 0.00, accounts_payable 0.00 210000.00",
		},
	}
	for name, check := range checks {
		if got := f.query(t, check.sql); got != check.want {
			t.Errorf("%s = %q, want %q", name, got, check.want)
		}
	}
	if len(f.audit.events) != 1 || f.audit.events[0].Entity != "goods_receipt" ||
		*f.audit.events[0].EntityID != received.ID {
		t.Errorf("audit = %+v", f.audit.events)
	}

	second, err := f.receive(f.receipt())
	if err != nil || second.DocumentNumber != "PB/2027/01/00002" {
		t.Fatalf("second receipt = %+v, %v", second, err)
	}
}

func TestReceiveGoods_AddsPPNOfTheProductToTheCost(t *testing.T) {
	f := newFixture(t)
	rule := uuid.New()
	f.exec(t, `INSERT INTO ms_tax_rules (id, name, rate_percent) VALUES ($1, 'PPN Uji', 11)`, rule)
	f.exec(t, `UPDATE ms_products SET tax_rule_id = $1 WHERE id = $2`, rule, f.productA)
	// Every product has a smallest unit; the read of a receipt names it.
	f.exec(t, `INSERT INTO ms_product_units (id, product_id, unit_id, conversion_factor, selling_price_amount)
		VALUES (gen_random_uuid(), $1, $2, 1, 0)`, f.productA, f.str)

	// 2 boxes at 500,000 less 5% plus PPN, corrected by Rp 1 to the invoice.
	receipt := f.receipt()
	receipt.Lines = []domain.ReceiptLine{line(f.productA, f.box, "2", "500000", "B-001", "2028-03-31")}
	receipt.Lines[0].DiscountValue = decimal.NewFromInt(5)
	corrected := money.Money{Decimal: decimal.NewFromInt(104501)}
	receipt.TaxAmount = &corrected
	received, err := f.receive(receipt)
	if err != nil {
		t.Fatalf("receive: %v", err)
	}

	got := f.query(t, `SELECT concat_ws(' ', r.tax_mode, l.unit_price_amount, l.discount_amount,
		l.tax_rate_percent, l.tax_amount, l.total_amount, b.batch_unit_cost,
		(SELECT sum(debit_amount) FROM account_journal_lines))
		FROM purchase_goods_receipts r
		JOIN purchase_goods_receipt_lines l ON l.goods_receipt_id = r.id
		JOIN stock_batches b ON b.id = l.batch_id`)
	want := "excluded 500000.00 50000.00 11.00 104501.00 1054501.00 5272.505000 1054501.00"
	if got != want {
		t.Errorf("stored = %s, want %s", got, want)
	}
	record, err := f.service.GetGoodsReceipt(context.Background(), ids.DefaultCompanyID, received.ID)
	if err != nil {
		t.Fatalf("get: %v", err)
	}
	sums := record.SubtotalAmount.String() + " " + record.DiscountAmount.String() + " " +
		record.TaxAmount.String() + " " + record.TotalAmount.String()
	if sums != "950000 50000 104501 1054501" || record.TaxMode != domain.TaxExcluded {
		t.Errorf("record = %s %s", record.TaxMode, sums)
	}
}

func TestReceiveGoods_PaysCashIntoTheChosenWarehouseOnAnEarlierDay(t *testing.T) {
	f := newFixture(t)
	warehouse := uuid.New()
	f.exec(t, `INSERT INTO ms_warehouses (id, company_id, name) VALUES ($1, $2, 'Gudang Uji')`,
		warehouse, ids.DefaultCompanyID)
	// Every product has a smallest unit; the read of a receipt names it.
	f.exec(t, `INSERT INTO ms_product_units (id, product_id, unit_id, conversion_factor, selling_price_amount)
		VALUES (gen_random_uuid(), $1, $3, 1, 0), (gen_random_uuid(), $2, $4, 1, 0)`,
		f.productA, f.productB, f.str, f.box)

	receipt := f.receipt()
	receipt.PaymentMethod, receipt.TermDays = domain.PaymentCash, 0
	receipt.WarehouseID, receipt.OrderReference, receipt.Notes = warehouse, " SP-7 ", "Titipan"
	receipt.ReceiptDate = time.Date(2026, 12, 20, 0, 0, 0, 0, time.UTC)
	receipt.OtherCost = money.Money{Decimal: decimal.NewFromInt(21000)}
	received, err := f.receive(receipt)
	if err != nil {
		t.Fatalf("receive: %v", err)
	}
	if received.DocumentNumber != "PB/2026/12/00001" {
		t.Errorf("number = %s, want the month of the receipt date", received.DocumentNumber)
	}

	got := f.query(t, `SELECT concat_ws(' ', r.receipt_date, r.invoice_date, r.payment_method,
		coalesce(r.due_date::text, '-'), r.order_reference, r.notes,
		(SELECT count(*) FROM stock_movements WHERE warehouse_id = r.warehouse_id AND movement_date = r.receipt_date),
		(SELECT string_agg(a.system_key || ' ' || l.credit_amount, '') FROM account_journal_lines l
			JOIN account_accounts a ON a.id = l.account_id WHERE l.credit_amount > 0))
		FROM purchase_goods_receipts r`)
	if want := "2026-12-20 2026-12-20 cash - SP-7 Titipan 2 cash 231000.00"; got != want {
		t.Errorf("stored = %s, want %s", got, want)
	}
	record, err := f.service.GetGoodsReceipt(context.Background(), ids.DefaultCompanyID, received.ID)
	if err != nil {
		t.Fatalf("get: %v", err)
	}
	if record.TotalAmount.String() != "231000" || record.SubtotalAmount.String() != "210000" ||
		record.WarehouseName == nil || *record.WarehouseName != "Gudang Uji" {
		t.Errorf("record = %s %s %v", record.TotalAmount, record.SubtotalAmount, record.WarehouseName)
	}
}

func TestReceiveGoods_RejectsAndWritesNothing(t *testing.T) {
	f := newFixture(t)
	customer := uuid.New()
	f.exec(t, `INSERT INTO ms_contacts (id, name, is_customer) VALUES ($1, 'Pelanggan Uji', true)`, customer)

	tests := map[string]struct {
		change func(*domain.GoodsReceipt)
		want   error
	}{
		"missing batch number": {func(r *domain.GoodsReceipt) { r.Lines[1].BatchNumber = "  " }, inventory.ErrBatchRequired},
		"missing expiry date":  {func(r *domain.GoodsReceipt) { r.Lines[1].ExpiryDate = nil }, inventory.ErrExpiryRequired},
		"expired batch": {func(r *domain.GoodsReceipt) {
			r.Lines[1] = line(f.productB, f.str, "1", "1", "X", "2026-12-31")
		}, domain.ErrBatchExpired},
		"receipt date after today": {func(r *domain.GoodsReceipt) {
			r.ReceiptDate = time.Date(2027, 1, 2, 0, 0, 0, 0, time.UTC)
		}, domain.ErrValidation("", "")},
		"unknown warehouse":    {func(r *domain.GoodsReceipt) { r.WarehouseID = uuid.New() }, inventory.ErrWarehouseNotFound},
		"customer as supplier": {func(r *domain.GoodsReceipt) { r.SupplierID = customer }, domain.ErrSupplierRequired},
		"unknown supplier":     {func(r *domain.GoodsReceipt) { r.SupplierID = uuid.New() }, domain.ErrSupplierRequired},
		"unit of another product": {func(r *domain.GoodsReceipt) { r.Lines[1].UnitID = f.box },
			domain.ErrValidation("", "")},
		"unknown product": {func(r *domain.GoodsReceipt) { r.Lines[1].ProductID = uuid.New() }, domain.ErrProductNotFound},
	}
	for name, test := range tests {
		t.Run(name, func(t *testing.T) {
			receipt := f.receipt()
			test.change(&receipt)
			if _, err := f.receive(receipt); !errors.Is(err, test.want) {
				t.Fatalf("error = %v, want %v", err, test.want)
			}
			if got := f.query(t, written); got != "0/0/0/0/0/0" {
				t.Fatalf("rows = %s, want nothing written", got)
			}
		})
	}
}

func TestReceiveGoods_RollsBackWhenTheAuditFails(t *testing.T) {
	f := newFixture(t)
	f.audit.err = errors.New("audit is down")
	if _, err := f.receive(f.receipt()); !errors.Is(err, f.audit.err) {
		t.Fatalf("error = %v, want the audit failure", err)
	}
	if got := f.query(t, written); got != "0/0/0/0/0/0" {
		t.Fatalf("rows = %s, want nothing written", got)
	}
}

func TestReceiveGoods_ReplaysARepeatedRequest(t *testing.T) {
	f := newFixture(t)
	receipt := f.receipt()
	first, err := f.receive(receipt)
	if err != nil {
		t.Fatalf("receive: %v", err)
	}
	receipt.Lines = receipt.Lines[:1]
	again, err := f.receive(receipt)
	if err != nil || again.ID != first.ID || !again.Replayed {
		t.Fatalf("replay = %+v, %v; want %s", again, err, first.ID)
	}
	if got := f.query(t, written); got != "1/2/2/2/1/1" {
		t.Fatalf("rows = %s, want one receipt", got)
	}
}

func TestReceiveGoods_PostsASimultaneousRequestOnce(t *testing.T) {
	f := newFixture(t)
	receipt := f.receipt()
	const requests = 4
	var wg sync.WaitGroup
	results := make([]app.ReceivedGoods, requests)
	errs := make([]error, requests)
	for i := range requests {
		wg.Add(1)
		go func() {
			defer wg.Done()
			results[i], errs[i] = f.receive(receipt)
		}()
	}
	wg.Wait()
	for i := range requests {
		if errs[i] != nil || results[i].ID != results[0].ID {
			t.Fatalf("request %d = %+v, %v", i, results[i], errs[i])
		}
	}
	if got := f.query(t, written); got != "1/2/2/2/1/1" {
		t.Fatalf("rows = %s, want one receipt", got)
	}
}

func TestReceiveGoods_RecordsTheDefaultWarehouse(t *testing.T) {
	f := newFixture(t)
	if _, err := f.receive(f.receipt()); err != nil {
		t.Fatalf("receive: %v", err)
	}
	got := f.query(t, `SELECT concat_ws(' ', w.is_default,
		(SELECT count(*) FROM stock_movements m WHERE m.warehouse_id = r.warehouse_id))
		FROM purchase_goods_receipts r JOIN ms_warehouses w ON w.id = r.warehouse_id`)
	if got != "t 2" {
		t.Errorf("warehouse = %s, want the default one with both movements", got)
	}
}
