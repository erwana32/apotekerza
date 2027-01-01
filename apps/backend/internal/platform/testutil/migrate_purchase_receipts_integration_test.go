//go:build integration

package testutil_test

import (
	"context"
	"errors"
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
	 conversion_factor, quantity, base_quantity, total_amount, batch_id)
	VALUES ($1, $2, $3, $4, $5, $6, $7, $8::numeric, $9::numeric, $10::numeric, $11)`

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
	wantConstraint(t, lines(receiptLine{1, 1, "1", "1", "-1", batch}),
		"purchase_goods_receipt_lines_total_amount_non_negative")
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
