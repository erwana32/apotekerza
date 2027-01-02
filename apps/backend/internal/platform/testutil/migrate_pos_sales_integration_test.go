//go:build integration

package testutil_test

import (
	"context"
	"errors"
	"testing"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/erwana32/apotekerza/internal/platform/ids"
)

// These tests write the sale tables directly: the database alone must keep a
// posted sale unchanged and its rows consistent.

const insertSale = `INSERT INTO pos_sales
	(id, company_id, document_number, sale_date, warehouse_id, client_request_id, client_created_at)
	SELECT $1, $2, $3, '2027-01-02', id, $4, now() FROM ms_warehouses WHERE company_id = $2 AND is_default`

type saleLine struct {
	quantity, base, price, rate, subtotal, tax, total string
	taxRule                                           *uuid.UUID
	exclusive                                         bool
}

type salePayment struct{ method, amount, tendered string }

// 2 strips of 10 at 5.550, PPN 11 % inside the price.
func goodSaleLine(rule uuid.UUID) saleLine {
	return saleLine{"2", "20", "5550", "11", "10000", "1100", "11100", &rule, false}
}

type saleFixture struct {
	pool                *pgxpool.Pool
	product, unit, rule uuid.UUID
}

func newSaleFixture(t *testing.T) saleFixture {
	t.Helper()
	f := saleFixture{pool: newStockFixture(t).pool, product: newID(t), unit: newID(t), rule: newID(t)}
	mustExec(t, f.pool, `INSERT INTO ms_products (id, code, name, product_type, drug_class)
		VALUES ('`+f.product.String()+`', 'OBT-0700', 'Obat Uji Jual', 'drug', 'otc');
		INSERT INTO ms_units (id, company_id, name)
		VALUES ('`+f.unit.String()+`', '`+ids.DefaultCompanyID.String()+`', 'Strip Jual');
		INSERT INTO ms_tax_rules (id, name, rate_percent) VALUES ('`+f.rule.String()+`', 'PPN Uji', 11)`)
	return f
}

// post saves a sale in one transaction, as a service does.
func (f saleFixture) post(id uuid.UUID, number string, request uuid.UUID, line saleLine, payment salePayment) error {
	ctx := context.Background()
	return pgx.BeginFunc(ctx, f.pool, func(tx pgx.Tx) error {
		if _, err := tx.Exec(ctx, insertSale, id, ids.DefaultCompanyID, number, request); err != nil {
			return err
		}
		if _, err := tx.Exec(ctx, `INSERT INTO pos_sale_lines (id, company_id, sale_id, line_no, product_id,
				unit_id, conversion_factor, quantity, base_quantity, unit_price_amount, tax_rule_id,
				tax_rate_percent, subtotal_amount, tax_amount, total_amount, is_tax_inclusive, cost_amount)
			VALUES (gen_random_uuid(), $1, $2, 1, $3, $4, 10, $5::numeric, $6::numeric, $7::numeric, $8,
				$9::numeric, $10::numeric, $11::numeric, $12::numeric, $13, 7000)`,
			ids.DefaultCompanyID, id, f.product, f.unit, line.quantity, line.base, line.price, line.taxRule,
			line.rate, line.subtotal, line.tax, line.total, !line.exclusive); err != nil {
			return err
		}
		_, err := tx.Exec(ctx, `INSERT INTO pos_sale_payments
				(id, company_id, sale_id, line_no, method, amount, tendered_amount)
			VALUES (gen_random_uuid(), $1, $2, 1, $3, $4::numeric, $5::numeric)`,
			ids.DefaultCompanyID, id, payment.method, payment.amount, payment.tendered)
		return err
	})
}

var goodPayment = salePayment{"cash", "11100", "20000"}

func TestSale_EnforcesShape(t *testing.T) {
	f := newSaleFixture(t)
	request := newID(t)
	if err := f.post(newID(t), "PJ/2027/01/00001", request, goodSaleLine(f.rule), goodPayment); err != nil {
		t.Fatalf("post: %v", err)
	}
	post := func(line saleLine, payment salePayment) error {
		return f.post(newID(t), "PJ/2027/01/00002", newID(t), line, payment)
	}
	wantConstraint(t, f.post(newID(t), "PJ/2027/01/00001", newID(t), goodSaleLine(f.rule), goodPayment),
		"pos_sales_company_id_document_number_key")
	wantConstraint(t, f.post(newID(t), "PJ/2027/01/00002", request, goodSaleLine(f.rule), goodPayment),
		"pos_sales_company_id_client_request_id_key")
	wantConstraint(t, f.post(newID(t), "PB/2027/01/00002", newID(t), goodSaleLine(f.rule), goodPayment),
		"pos_sales_document_number_format")

	change := func(edit func(*saleLine)) saleLine {
		line := goodSaleLine(f.rule)
		edit(&line)
		return line
	}
	cases := []struct {
		constraint string
		line       saleLine
	}{
		{"pos_sale_lines_base_quantity_converted", change(func(l *saleLine) { l.base = "2" })},
		{"pos_sale_lines_total_amount_priced", change(func(l *saleLine) { l.total = "11000"; l.subtotal = "9900" })},
		{"pos_sale_lines_total_amount_split", change(func(l *saleLine) { l.subtotal = "11100" })},
		{"pos_sale_lines_tax_rate_percent_needs_rule", change(func(l *saleLine) { l.taxRule = nil })},
		{"pos_sale_lines_tax_amount_needs_rate", change(func(l *saleLine) { l.rate = "0" })},
		{"pos_sale_lines_total_amount_priced", change(func(l *saleLine) {
			l.price, l.total, l.subtotal, l.tax = "0", "0", "0", "0"
		})},
	}
	for _, c := range cases {
		wantConstraint(t, post(c.line, goodPayment), c.constraint)
	}
	// With PPN on top of the price, the price times the quantity is the subtotal.
	added := change(func(l *saleLine) { l.exclusive, l.subtotal, l.tax, l.total = true, "11100", "1221", "12321" })
	if err := f.post(newID(t), "PJ/2027/01/00003", newID(t), added, salePayment{"cash", "12321", "12321"}); err != nil {
		t.Fatalf("exclusive sale: %v", err)
	}
	wantConstraint(t, post(change(func(l *saleLine) { l.exclusive = true }), goodPayment),
		"pos_sale_lines_total_amount_priced")

	wantConstraint(t, post(goodSaleLine(f.rule), salePayment{"qris", "11100", "11100"}),
		"pos_sale_payments_method_allowed")
	wantConstraint(t, post(goodSaleLine(f.rule), salePayment{"cash", "11100", "11000"}),
		"pos_sale_payments_tendered_amount_covers")
}

func TestSale_IsImmutable(t *testing.T) {
	f := newSaleFixture(t)
	sale := newID(t)
	if err := f.post(sale, "PJ/2027/01/00001", newID(t), goodSaleLine(f.rule), goodPayment); err != nil {
		t.Fatalf("post: %v", err)
	}
	for _, statement := range []string{
		`UPDATE pos_sales SET is_pkp = true`,
		`DELETE FROM pos_sales`,
		`TRUNCATE pos_sales CASCADE`,
		`UPDATE pos_sale_lines SET line_no = 2`,
		`DELETE FROM pos_sale_lines`,
		`TRUNCATE pos_sale_lines`,
		`UPDATE pos_sale_payments SET tendered_amount = 99999`,
		`DELETE FROM pos_sale_payments`,
		`TRUNCATE pos_sale_payments`,
	} {
		wantRestricted(t, f.pool, statement)
	}
	// Nothing can be added to a sale of an earlier transaction.
	_, err := f.pool.Exec(context.Background(), `INSERT INTO pos_sale_payments
		(id, company_id, sale_id, line_no, method, amount, tendered_amount)
		VALUES (gen_random_uuid(), $1, $2, 2, 'cash', 1, 1)`, ids.DefaultCompanyID, sale)
	wantConstraint(t, err, "pos_sale_payments_same_transaction")
	_, err = f.pool.Exec(context.Background(), `INSERT INTO pos_sale_lines (id, company_id, sale_id, line_no,
			product_id, unit_id, conversion_factor, quantity, base_quantity, unit_price_amount,
			subtotal_amount, total_amount, is_tax_inclusive, cost_amount)
		VALUES (gen_random_uuid(), $1, $2, 2, $3, $4, 1, 1, 1, 1, 1, 1, true, 0)`,
		ids.DefaultCompanyID, sale, f.product, f.unit)
	wantConstraint(t, err, "pos_sale_lines_same_transaction")
}

// wantRestricted runs a statement that the append-only triggers must refuse.
func wantRestricted(t *testing.T, pool *pgxpool.Pool, statement string) {
	t.Helper()
	_, err := pool.Exec(context.Background(), statement)
	var pgErr *pgconn.PgError
	if !errors.As(err, &pgErr) || pgErr.Code != "23001" {
		t.Errorf("%s: error = %v, want restrict_violation", statement, err)
	}
}
