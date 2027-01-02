//go:build integration

package testutil_test

import (
	"context"
	"testing"

	"github.com/erwana32/apotekerza/internal/platform/testutil"
)

// beforeTaxSnapshots is the last migration before the PPN snapshot columns.
const beforeTaxSnapshots int64 = 20270102090000

// A receipt posted before PPN was recorded as capitalised or credited keeps its
// amounts and reads as capitalised, with its cost, although no row is updated.
func TestMigration_TaxSnapshots_ReadEarlierReceiptsAsCapitalised(t *testing.T) {
	ctx := context.Background()
	pool, dsn := testutil.NewEmptyDatabase(t)
	if err := testutil.MigrateUpTo(ctx, dsn, beforeTaxSnapshots); err != nil {
		t.Fatalf("migrate to the version before: %v", err)
	}
	mustExec(t, pool, `
		INSERT INTO ms_contacts (id, name, is_supplier) VALUES (gen_random_uuid(), 'PBF Uji', true);
		INSERT INTO ms_products (id, code, name, product_type, drug_class)
			VALUES (gen_random_uuid(), 'OBT-0800', 'Obat Uji Pajak', 'drug', 'otc');
		INSERT INTO ms_units (id, company_id, name)
			SELECT gen_random_uuid(), company_id, 'Satuan Pajak' FROM ms_warehouses WHERE is_default;
		INSERT INTO ms_tax_rules (id, name, rate_percent) VALUES (gen_random_uuid(), 'PPN Lama', 11);
		INSERT INTO stock_batches (id, company_id, product_id, batch_unit_cost)
			SELECT gen_random_uuid(), w.company_id, p.id, 0 FROM ms_products p, ms_warehouses w WHERE w.is_default;
		INSERT INTO purchase_goods_receipts
			(id, company_id, document_number, receipt_date, supplier_id, client_request_id, tax_mode)
		SELECT gen_random_uuid(), b.company_id, 'PB/2027/01/00001', '2027-01-01', c.id, gen_random_uuid(), 'excluded'
		FROM stock_batches b, ms_contacts c;
		INSERT INTO purchase_goods_receipt_lines (id, company_id, goods_receipt_id, line_no, product_id, unit_id,
			conversion_factor, quantity, base_quantity, total_amount, batch_id, unit_price_amount,
			tax_rule_id, tax_rate_percent, tax_amount, other_amount)
		SELECT gen_random_uuid(), b.company_id, r.id, 1, b.product_id, u.id, 1, 100, 100, 111000, b.id, 1000,
			t.id, 11, 11000, 500
		FROM stock_batches b, purchase_goods_receipts r, ms_units u, ms_tax_rules t
		WHERE u.name = 'Satuan Pajak' AND t.name = 'PPN Lama'`)

	if err := testutil.MigrateUp(ctx, dsn); err != nil {
		t.Fatalf("migrate the rest: %v", err)
	}

	if got := countRows(t, pool, `SELECT count(*) FROM purchase_goods_receipts r
		JOIN purchase_goods_receipt_lines l ON l.goods_receipt_id = r.id
		WHERE r.input_tax_treatment = 'capitalised' AND r.supplier_tax_invoice_number IS NULL
			AND l.total_amount = 111000 AND l.tax_amount = 11000
			AND l.input_tax_amount = 0 AND l.cost_amount = 111500`); got != 1 {
		t.Fatalf("earlier receipt lines with the expected treatment and cost = %d, want 1", got)
	}
}
