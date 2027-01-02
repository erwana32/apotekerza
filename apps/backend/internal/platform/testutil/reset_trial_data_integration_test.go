//go:build integration

package testutil_test

import (
	"context"
	"os"
	"strings"
	"testing"

	"github.com/erwana32/apotekerza/internal/platform/testutil"
)

// runbookSQL returns the ```sql block of the reset runbook, so the script people
// paste on a server is the script this test runs.
func runbookSQL(t *testing.T) string {
	t.Helper()
	content, err := os.ReadFile("../../../../../docs/runbooks/reset-trial-data.md")
	if err != nil {
		t.Fatalf("read the runbook: %v", err)
	}
	_, after, found := strings.Cut(string(content), "```sql\n")
	script, _, closed := strings.Cut(after, "```")
	if !found || !closed {
		t.Fatal("the runbook has no sql block")
	}
	return script
}

func TestResetTrialData_ErasesBooksAndKeepsProtection(t *testing.T) {
	ctx := context.Background()
	pool := testutil.NewDatabase(t)
	balanced := []journalLine{
		{accountID(t, pool, "cash"), "100.00", "0"},
		{accountID(t, pool, "sales_revenue"), "0", "100.00"},
	}
	if _, err := postRaw(t, pool, "JU/2026/12/00001", nil, balanced...); err != nil {
		t.Fatalf("post: %v", err)
	}

	mustExec(t, pool, `INSERT INTO ms_products (id, code, name, product_type, drug_class)
		VALUES (gen_random_uuid(), 'OBT-0301', 'Obat Uji Reset', 'drug', 'otc');
		INSERT INTO stock_batches (id, company_id, product_id, batch_unit_cost)
		SELECT gen_random_uuid(), w.company_id, p.id, 0 FROM ms_products p, ms_warehouses w WHERE w.is_default;
		INSERT INTO stock_movements (id, company_id, warehouse_id, product_id, batch_id, quantity,
			batch_unit_cost, value_amount, reason, movement_date, source_type, source_id)
		SELECT gen_random_uuid(), b.company_id, w.id, b.product_id, b.id, 1, 0, 0, 'receipt',
			'2026-12-31', 'test', b.id
		FROM stock_batches b JOIN ms_warehouses w ON w.company_id = b.company_id AND w.is_default`)

	// A goods receipt whose line points to the batch.
	mustExec(t, pool, `INSERT INTO ms_contacts (id, name, is_supplier)
		VALUES (gen_random_uuid(), 'PBF Uji', true);
		INSERT INTO ms_units (id, company_id, name)
		SELECT gen_random_uuid(), company_id, 'Satuan Reset' FROM stock_batches;
		INSERT INTO purchase_goods_receipts
			(id, company_id, document_number, receipt_date, supplier_id, client_request_id)
		SELECT gen_random_uuid(), b.company_id, 'PB/2026/12/00001', '2026-12-31', c.id, gen_random_uuid()
		FROM stock_batches b, ms_contacts c;
		INSERT INTO purchase_goods_receipt_lines (id, company_id, goods_receipt_id, line_no,
			product_id, unit_id, conversion_factor, quantity, base_quantity, total_amount, batch_id,
			unit_price_amount)
		SELECT gen_random_uuid(), b.company_id, r.id, 1, b.product_id, u.id, 1, 1, 1, 0, b.id, 0
		FROM stock_batches b, purchase_goods_receipts r, ms_units u WHERE u.name = 'Satuan Reset';
		INSERT INTO purchase_goods_receipt_sequences (company_id, period, last_number)
		SELECT company_id, '2026-12-01', 1 FROM stock_batches`)

	// A sale with its line and payment, posted in one transaction.
	mustExec(t, pool, `INSERT INTO pos_sales (id, company_id, document_number, sale_date, warehouse_id,
			client_request_id, client_created_at)
		SELECT gen_random_uuid(), company_id, 'PJ/2026/12/00001', '2026-12-31', id, gen_random_uuid(), now()
		FROM ms_warehouses WHERE is_default;
		INSERT INTO pos_sale_lines (id, company_id, sale_id, line_no, product_id, unit_id, conversion_factor,
			quantity, base_quantity, unit_price_amount, subtotal_amount, total_amount, is_tax_inclusive, cost_amount)
		SELECT gen_random_uuid(), s.company_id, s.id, 1, p.id, u.id, 1, 1, 1, 1, 1, 1, true, 0
		FROM pos_sales s, ms_products p, ms_units u WHERE u.name = 'Satuan Reset';
		INSERT INTO pos_sale_payments (id, company_id, sale_id, line_no, method, amount, tendered_amount)
		SELECT gen_random_uuid(), company_id, id, 1, 'cash', 1, 1 FROM pos_sales;
		INSERT INTO pos_sale_sequences (company_id, period, last_number)
		SELECT company_id, '2026-12-01', 1 FROM pos_sales`)

	mustExec(t, pool, runbookSQL(t))

	if got := countRows(t, pool, `SELECT count(*) FROM pos_sales`) +
		countRows(t, pool, `SELECT count(*) FROM pos_sale_lines`) +
		countRows(t, pool, `SELECT count(*) FROM pos_sale_payments`) +
		countRows(t, pool, `SELECT count(*) FROM pos_sale_sequences`); got != 0 {
		t.Fatalf("sale rows after the reset = %d, want 0", got)
	}

	if got := countRows(t, pool, `SELECT count(*) FROM purchase_goods_receipts`) +
		countRows(t, pool, `SELECT count(*) FROM purchase_goods_receipt_lines`) +
		countRows(t, pool, `SELECT count(*) FROM purchase_goods_receipt_sequences`); got != 0 {
		t.Fatalf("goods receipt rows after the reset = %d, want 0", got)
	}

	if got := countRows(t, pool, `SELECT count(*) FROM stock_movements`) +
		countRows(t, pool, `SELECT count(*) FROM stock_batches`); got != 0 {
		t.Fatalf("stock rows after the reset = %d, want 0", got)
	}

	if got := countRows(t, pool, `SELECT count(*) FROM account_journal_entries`); got != 0 {
		t.Fatalf("journals after the reset = %d, want 0", got)
	}
	if got := countRows(t, pool, `SELECT count(*) FROM account_accounts`); got != 6 {
		t.Fatalf("accounts after the reset = %d, want 6", got)
	}
	// TRUNCATE ... CASCADE on the headers also hits the lines, whose trigger
	// would reject it alone, so look at every trigger itself.
	if got := countRows(t, pool, `SELECT count(*) FROM pg_trigger WHERE tgenabled = 'O' AND tgname IN (
		'account_journal_entries_no_update_delete', 'account_journal_entries_no_truncate',
		'account_journal_lines_no_update_delete', 'account_journal_lines_no_truncate',
		'stock_batches_no_update_delete', 'stock_batches_no_truncate',
		'stock_movements_no_update_delete', 'stock_movements_no_truncate',
		'purchase_goods_receipts_no_delete', 'purchase_goods_receipts_cancel_only',
		'purchase_goods_receipts_no_truncate',
		'purchase_goods_receipt_lines_no_update_delete', 'purchase_goods_receipt_lines_no_truncate',
		'pos_sales_no_update_delete', 'pos_sales_no_truncate',
		'pos_sale_lines_no_update_delete', 'pos_sale_lines_no_truncate',
		'pos_sale_payments_no_update_delete', 'pos_sale_payments_no_truncate')`); got != 19 {
		t.Fatalf("enabled append-only triggers = %d, want 19", got)
	}
	for _, statement := range []string{
		`TRUNCATE account_journal_lines`,
		`TRUNCATE account_journal_entries CASCADE`,
		`TRUNCATE stock_movements`,
		`TRUNCATE stock_batches CASCADE`,
	} {
		if _, err := pool.Exec(ctx, statement); err == nil {
			t.Fatalf("%s succeeded after the reset, want the protection back on", statement)
		}
	}
}
