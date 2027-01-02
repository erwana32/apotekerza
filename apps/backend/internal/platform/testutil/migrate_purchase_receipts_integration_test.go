//go:build integration

package testutil_test

import (
	"context"
	"errors"
	"fmt"
	"testing"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"

	"github.com/erwana32/apotekerza/internal/platform/ids"
)

// These tests write the goods receipt tables directly: the database alone must
// keep a posted receipt unchanged and its lines consistent.

const insertGoodsReceipt = `INSERT INTO purchase_goods_receipts
	(id, company_id, document_number, status, receipt_date, supplier_id,
	 supplier_reference, client_request_id)
	VALUES ($1, $2, $3, $4, '2027-01-01', $5, $6, $7)`

const insertGoodsReceiptLine = `INSERT INTO purchase_goods_receipt_lines
	(id, company_id, goods_receipt_id, line_no, product_id, unit_id,
	 conversion_factor, quantity, base_quantity, total_amount, batch_id, unit_price_amount)
	VALUES ($1, $2, $3, $4, $5, $6, $7, $8::numeric, $9::numeric, $10::numeric, $11,
		CASE WHEN $8::numeric = 0 THEN 0 ELSE $10::numeric / $8::numeric END)`

// receiptFixture is a stock fixture with a supplier, a unit, and one posted
// receipt with one line for the fixture's batch.
type receiptFixture struct {
	stockFixture
	supplier, unit, receipt, request uuid.UUID
}

type receiptLine struct {
	lineNo, factor        int
	quantity, base, total string
	batch                 uuid.UUID
}

func newReceiptFixture(t *testing.T) receiptFixture {
	t.Helper()
	f := receiptFixture{
		stockFixture: newStockFixture(t),
		supplier:     newID(t), unit: newID(t), receipt: newID(t), request: newID(t),
	}
	mustExec(t, f.pool, `INSERT INTO ms_contacts (id, name, is_supplier)
		VALUES ('`+f.supplier.String()+`', 'PBF Uji', true);
		INSERT INTO ms_units (id, company_id, name)
		VALUES ('`+f.unit.String()+`', '`+ids.DefaultCompanyID.String()+`', 'Satuan Uji')`)
	if err := f.post(f.receipt, "PB/2027/01/00001", "posted", "SJ-1", f.request,
		receiptLine{1, 100, "2", "200", "150000", f.batch}); err != nil {
		t.Fatalf("post receipt: %v", err)
	}
	return f
}

// post saves a header and its lines in one transaction, as a service does.
func (f receiptFixture) post(id uuid.UUID, number, status string, reference any, request uuid.UUID,
	lines ...receiptLine) error {
	ctx := context.Background()
	return pgx.BeginFunc(ctx, f.pool, func(tx pgx.Tx) error {
		if _, err := tx.Exec(ctx, insertGoodsReceipt,
			id, ids.DefaultCompanyID, number, status, f.supplier, reference, request); err != nil {
			return err
		}
		for _, l := range lines {
			if _, err := tx.Exec(ctx, insertGoodsReceiptLine, uuid.New(), ids.DefaultCompanyID, id,
				l.lineNo, f.product, f.unit, l.factor, l.quantity, l.base, l.total, l.batch); err != nil {
				return err
			}
		}
		return nil
	})
}

func TestGoodsReceipt_IsImmutable(t *testing.T) {
	f := newReceiptFixture(t)
	for _, statement := range []string{
		`UPDATE purchase_goods_receipts SET supplier_reference = 'SJ-2'`,
		`DELETE FROM purchase_goods_receipts`,
		`TRUNCATE purchase_goods_receipts CASCADE`,
		`UPDATE purchase_goods_receipt_lines SET total_amount = 1`,
		`DELETE FROM purchase_goods_receipt_lines`,
		`TRUNCATE purchase_goods_receipt_lines`,
	} {
		_, err := f.pool.Exec(context.Background(), statement)
		var pgErr *pgconn.PgError
		if !errors.As(err, &pgErr) || pgErr.Code != "23001" {
			t.Errorf("%s: error = %v, want restrict_violation", statement, err)
		}
	}
}

// The one change a header allows, whoever writes, is being cancelled once.
func TestGoodsReceipt_AllowsOnlyCancelling(t *testing.T) {
	f := newReceiptFixture(t)
	if err := f.post(newID(t), "PB/2027/01/00002", "posted", nil, newID(t)); err != nil {
		t.Fatalf("post: %v", err)
	}
	const only = "purchase_goods_receipts_cancel_only"
	const length = "purchase_goods_receipts_cancel_reason_length"
	const one = ` WHERE document_number = 'PB/2027/01/00002'`
	const cancel = `UPDATE purchase_goods_receipts SET status = 'cancelled', cancel_reason = `
	refuse := func(sql, constraint string) {
		t.Helper()
		_, err := f.pool.Exec(context.Background(), sql)
		wantConstraint(t, err, constraint)
	}

	refuse(`UPDATE purchase_goods_receipts SET notes = 'x'`+one, only)
	refuse(cancel+`'Salah', notes = 'x'`+one, only)
	refuse(cancel+`' '`+one, length)
	refuse(cancel+`' Salah '`+one, length)
	refuse(cancel+`repeat('a', 201)`+one, length)
	refuse(`UPDATE purchase_goods_receipts SET status = 'cancelled'`+one,
		"purchase_goods_receipts_cancel_reason_matches_status")
	refuse(`INSERT INTO purchase_goods_receipts (id, company_id, document_number, status, receipt_date,
			supplier_id, client_request_id, cancel_reason)
		SELECT gen_random_uuid(), company_id, 'PB/2027/01/99999', 'cancelled', receipt_date,
			supplier_id, gen_random_uuid(), 'x' FROM purchase_goods_receipts`+one, only)

	mustExec(t, f.pool, cancel+`'Salah pemasok'`+one)
	if got := countRows(t, f.pool, `SELECT count(*) FROM purchase_goods_receipts`+one+
		` AND status = 'cancelled' AND cancel_reason = 'Salah pemasok' AND cancelled_at IS NOT NULL`); got != 1 {
		t.Fatalf("cancelled receipts = %d, want 1", got)
	}
	refuse(cancel+`'Lagi'`+one, only)
	refuse(`UPDATE purchase_goods_receipts SET status = 'posted', cancel_reason = NULL, cancelled_at = NULL`+one, only)
}

// PPN is claimed only against a tax invoice, and never more than the line carries.
func TestGoodsReceipt_EnforcesTaxSnapshot(t *testing.T) {
	f := newReceiptFixture(t)
	header := func(columns, values string) error {
		_, err := f.pool.Exec(context.Background(), `INSERT INTO purchase_goods_receipts
			(id, company_id, document_number, receipt_date, supplier_id, client_request_id, `+columns+`)
			VALUES (gen_random_uuid(), $1, 'PB/2027/01/00009', '2027-01-02', $2, gen_random_uuid(), `+values+`)`,
			ids.DefaultCompanyID, f.supplier)
		return err
	}
	wantConstraint(t, header("input_tax_treatment", "'deducted'"),
		"purchase_goods_receipts_input_tax_treatment_allowed")
	wantConstraint(t, header("input_tax_treatment", "'credited'"),
		"purchase_goods_receipts_input_tax_treatment_has_invoice")
	wantConstraint(t, header("supplier_tax_invoice_number", "'010.000-27.00000001'"),
		"purchase_goods_receipts_supplier_tax_invoice_date_complete")
	wantConstraint(t, header("supplier_tax_invoice_number, supplier_tax_invoice_date", "' 1', '2027-01-02'"),
		"purchase_goods_receipts_supplier_tax_invoice_number_length")

	// The fixture's line carries no PPN, so none of it can be claimed.
	_, err := f.pool.Exec(context.Background(), `INSERT INTO purchase_goods_receipt_lines
		(id, company_id, goods_receipt_id, line_no, product_id, unit_id, conversion_factor, quantity,
		 base_quantity, total_amount, batch_id, unit_price_amount, input_tax_amount)
		SELECT gen_random_uuid(), company_id, goods_receipt_id, 2, product_id, unit_id, conversion_factor,
			quantity, base_quantity, total_amount, batch_id, unit_price_amount, 1
		FROM purchase_goods_receipt_lines`)
	if err == nil {
		t.Fatal("a claimed PPN above the line's PPN was accepted")
	}
}

func TestGoodsReceipt_EnforcesShape(t *testing.T) {
	f := newReceiptFixture(t)

	header := func(number, status string, reference any, request uuid.UUID) error {
		return f.post(newID(t), number, status, reference, request)
	}
	// Without a supplier reference.
	if err := header("PB/2027/01/00002", "posted", nil, newID(t)); err != nil {
		t.Fatalf("receipt without a reference: %v", err)
	}
	wantConstraint(t, header("PB/2027/01/00001", "posted", nil, newID(t)),
		"purchase_goods_receipts_company_id_document_number_key")
	wantConstraint(t, header("PB/2027/01/00003", "posted", nil, f.request),
		"purchase_goods_receipts_company_id_client_request_id_key")
	wantConstraint(t, header("JU/2027/01/00003", "posted", nil, newID(t)),
		"purchase_goods_receipts_document_number_format")
	wantConstraint(t, header("PB/2027/01/00003", "draft", nil, newID(t)),
		"purchase_goods_receipts_status_allowed")
	wantConstraint(t, header("PB/2027/01/00003", "posted", " SJ", newID(t)),
		"purchase_goods_receipts_supplier_reference_trimmed")
	wantConstraint(t, header("PB/2027/01/00003", "posted", "", newID(t)),
		"purchase_goods_receipts_supplier_reference_length")

	batch := newID(t)
	mustExec(t, f.pool, `INSERT INTO stock_batches (id, company_id, product_id, batch_unit_cost)
		VALUES ('`+batch.String()+`', '`+ids.DefaultCompanyID.String()+`', '`+f.product.String()+`', 0)`)
	lines := func(l ...receiptLine) error {
		return f.post(newID(t), "PB/2027/01/00003", "posted", nil, newID(t), l...)
	}
	free := receiptLine{1, 1, "1", "1", "0", batch}
	wantConstraint(t, lines(free, receiptLine{1, 1, "1", "1", "0", newID(t)}),
		"purchase_goods_receipt_lines_goods_receipt_id_line_no_key")
	wantConstraint(t, lines(receiptLine{1, 1, "1", "1", "0", f.batch}),
		"purchase_goods_receipt_lines_batch_id_key")
	wantConstraint(t, lines(receiptLine{0, 1, "1", "1", "0", batch}),
		"purchase_goods_receipt_lines_line_no_positive")
	wantConstraint(t, lines(receiptLine{1, 0, "1", "0", "0", batch}),
		"purchase_goods_receipt_lines_conversion_factor_positive")
	wantConstraint(t, lines(receiptLine{1, 1, "0", "0", "0", batch}),
		"purchase_goods_receipt_lines_quantity_positive")
	wantConstraint(t, lines(receiptLine{1, 10, "2", "2", "0", batch}),
		"purchase_goods_receipt_lines_base_quantity_converted")
	// A negative total also breaks the price checks, and PostgreSQL reports the
	// first in name order.
	wantConstraint(t, lines(receiptLine{1, 1, "1", "1", "-1", batch}),
		"purchase_goods_receipt_lines_cost_amount_non_negative")
	wantConstraint(t, lines(receiptLine{1, 1, "1", "1", "0", newID(t)}),
		"purchase_goods_receipt_lines_batch_id_fkey")

	// A line cannot be added to a receipt that is already posted.
	_, err := f.pool.Exec(context.Background(), insertGoodsReceiptLine, uuid.New(), ids.DefaultCompanyID,
		f.receipt, 2, f.product, f.unit, 1, "1", "1", "0", batch)
	wantConstraint(t, err, "purchase_goods_receipt_lines_same_transaction")

	// Bonus goods cost nothing.
	if err := lines(free); err != nil {
		t.Fatalf("free line: %v", err)
	}
}

// pricedLine is the price part of a receipt line.
type pricedLine struct {
	price, discountType, discountValue, discount, rate, tax, total any
	rule                                                           any
}

func TestGoodsReceiptLine_EnforcesPrices(t *testing.T) {
	f := newReceiptFixture(t)
	ctx := context.Background()

	rule := newID(t)
	mustExec(t, f.pool, `INSERT INTO ms_tax_rules (id, name, rate_percent)
		VALUES ('`+rule.String()+`', 'PPN Uji', 11)`)

	// save posts a receipt with one priced line of 2 units, in its own batch.
	number := 1
	save := func(mode string, l pricedLine) error {
		number++
		batch, receipt := newID(t), newID(t)
		mustExec(t, f.pool, `INSERT INTO stock_batches (id, company_id, product_id, batch_unit_cost)
			VALUES ('`+batch.String()+`', '`+ids.DefaultCompanyID.String()+`', '`+f.product.String()+`', 0)`)
		return pgx.BeginFunc(ctx, f.pool, func(tx pgx.Tx) error {
			if _, err := tx.Exec(ctx, `INSERT INTO purchase_goods_receipts
				(id, company_id, document_number, receipt_date, supplier_id, client_request_id, tax_mode)
				VALUES ($1, $2, $3, '2027-01-01', $4, $5, $6)`, receipt, ids.DefaultCompanyID,
				fmt.Sprintf("PB/2027/01/%05d", number), f.supplier, uuid.New(), mode); err != nil {
				return err
			}
			_, err := tx.Exec(ctx, `INSERT INTO purchase_goods_receipt_lines
				(id, company_id, goods_receipt_id, line_no, product_id, unit_id, conversion_factor,
				 quantity, base_quantity, total_amount, batch_id, unit_price_amount, discount_type,
				 discount_value, discount_amount, tax_rule_id, tax_rate_percent, tax_amount)
				VALUES ($1, $2, $3, 1, $4, $5, 100, 2, 200, $6, $7, $8, $9, $10, $11, $12, $13, $14)`,
				uuid.New(), ids.DefaultCompanyID, receipt, f.product, f.unit, l.total, batch,
				l.price, l.discountType, l.discountValue, l.discount, l.rule, l.rate, l.tax)
			return err
		})
	}

	// 2 x 500,000 less 5%, PPN 11% on top.
	excluded := pricedLine{price: "500000", discountType: "percent", discountValue: "5",
		discount: "50000", rule: rule, rate: "11", tax: "104500", total: "1054500"}
	if err := save("excluded", excluded); err != nil {
		t.Fatalf("PPN excluded: %v", err)
	}
	included := pricedLine{price: "15000", discountType: "amount", discountValue: "0",
		discount: "0", rule: rule, rate: "11", tax: "2972.97", total: "30000"}
	if err := save("included", included); err != nil {
		t.Fatalf("PPN included: %v", err)
	}
	wantConstraint(t, save("later", excluded), "purchase_goods_receipts_tax_mode_allowed")

	broken := func(change func(*pricedLine), constraint string) {
		t.Helper()
		l := excluded
		change(&l)
		wantConstraint(t, save("excluded", l), "purchase_goods_receipt_lines_"+constraint)
	}
	broken(func(l *pricedLine) { l.price = nil }, "unit_price_amount_required")
	broken(func(l *pricedLine) { l.total = "1000000" }, "total_amount_priced")
	broken(func(l *pricedLine) { l.discountType = "free" }, "discount_type_allowed")
	broken(func(l *pricedLine) { l.discountValue = "101" }, "discount_value_percent_range")
	broken(func(l *pricedLine) { l.discount, l.tax, l.total = "1000000.01", "0", "0" },
		"discount_amount_range")
	broken(func(l *pricedLine) { l.rate = "101" }, "tax_rate_percent_range")
	broken(func(l *pricedLine) { l.rule = nil }, "tax_amount_has_rule")
	broken(func(l *pricedLine) { l.rule = newID(t) }, "tax_rule_id_fkey")
}
