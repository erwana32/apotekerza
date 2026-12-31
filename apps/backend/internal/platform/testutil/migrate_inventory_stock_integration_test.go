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
	"github.com/erwana32/apotekerza/internal/platform/testutil"
)

// These tests write the stock tables directly, the way a module that skips
// inventory.Receive would: the database alone must protect the stock book.

const insertStockBatch = `INSERT INTO stock_batches
	(id, company_id, product_id, batch_number, expiry_date, batch_unit_cost)
	VALUES ($1, $2, $3, $4, $5::date, $6::numeric)`

const insertStockMovement = `INSERT INTO stock_movements
	(id, company_id, warehouse_id, product_id, batch_id, quantity, batch_unit_cost,
	 value_amount, reason, movement_date, source_type, source_id)
	VALUES ($1, $2, $3, $4, $5, $6::numeric, 500, $7::numeric, $8, '2026-12-31', 'test', $1)`

type stockFixture struct {
	pool                      *pgxpool.Pool
	warehouse, product, batch uuid.UUID
}

func newStockFixture(t *testing.T) stockFixture {
	t.Helper()
	f := stockFixture{pool: testutil.NewDatabase(t), product: newID(t), batch: newID(t)}
	if err := f.pool.QueryRow(context.Background(),
		`SELECT id FROM ms_warehouses WHERE company_id = $1 AND is_default`,
		ids.DefaultCompanyID).Scan(&f.warehouse); err != nil {
		t.Fatalf("default warehouse: %v", err)
	}
	mustExec(t, f.pool, `INSERT INTO ms_products (id, code, name, product_type, drug_class)
		VALUES ('`+f.product.String()+`', 'OBT-0300', 'Obat Uji Stok', 'drug', 'otc')`)
	if _, err := f.pool.Exec(context.Background(), insertStockBatch,
		f.batch, ids.DefaultCompanyID, f.product, "B-001", "2027-03-31", "500"); err != nil {
		t.Fatalf("insert batch: %v", err)
	}
	return f
}

func (f stockFixture) move(quantity, value, reason string) error {
	_, err := f.pool.Exec(context.Background(), insertStockMovement,
		uuid.New(), ids.DefaultCompanyID, f.warehouse, f.product, f.batch, quantity, value, reason)
	return err
}

func TestStock_IsAppendOnly(t *testing.T) {
	f := newStockFixture(t)
	if err := f.move("10", "5000", "receipt"); err != nil {
		t.Fatalf("receive: %v", err)
	}
	for _, statement := range []string{
		`UPDATE stock_batches SET batch_unit_cost = 1`,
		`DELETE FROM stock_batches`,
		`TRUNCATE stock_batches CASCADE`,
		`UPDATE stock_movements SET quantity = quantity`,
		`DELETE FROM stock_movements`,
		`TRUNCATE stock_movements`,
	} {
		_, err := f.pool.Exec(context.Background(), statement)
		var pgErr *pgconn.PgError
		if !errors.As(err, &pgErr) || pgErr.Code != "23001" {
			t.Errorf("%s: error = %v, want restrict_violation", statement, err)
		}
	}
}

func TestStock_RejectsNegativeBatch(t *testing.T) {
	f := newStockFixture(t)
	if err := f.move("10", "5000", "receipt"); err != nil {
		t.Fatalf("receive: %v", err)
	}
	wantConstraint(t, f.move("-11", "-5000", "issue"), "stock_movements_not_negative")
	wantConstraint(t, f.move("-5", "-5001", "issue"), "stock_movements_not_negative")
	if err := f.move("-10", "-5000", "issue"); err != nil {
		t.Fatalf("issue all of the batch: %v", err)
	}

	// The check runs at commit, so an issue and the receipt that covers it may
	// share a transaction in either order.
	ctx := context.Background()
	err := pgx.BeginFunc(ctx, f.pool, func(tx pgx.Tx) error {
		for _, m := range [][3]string{{"-1", "-500", "issue"}, {"1", "500", "receipt"}} {
			if _, err := tx.Exec(ctx, insertStockMovement, uuid.New(), ids.DefaultCompanyID,
				f.warehouse, f.product, f.batch, m[0], m[1], m[2]); err != nil {
				return err
			}
		}
		return nil
	})
	if err != nil {
		t.Fatalf("issue covered later in the same transaction: %v", err)
	}
}

func TestStock_EnforcesShape(t *testing.T) {
	f := newStockFixture(t)
	ctx := context.Background()

	wantConstraint(t, f.move("-1", "0", "receipt"), "stock_movements_quantity_direction")
	wantConstraint(t, f.move("0", "0", "receipt"), "stock_movements_quantity_direction")
	wantConstraint(t, f.move("1", "-1", "receipt"), "stock_movements_value_amount_direction")
	// An unknown reason also breaks the direction rule, which PostgreSQL reports
	// first (constraints are checked in name order).
	wantConstraint(t, f.move("1", "1", "transfer"), "stock_movements_quantity_direction")

	batch := func(number, expiry any, cost string) error {
		_, err := f.pool.Exec(ctx, insertStockBatch,
			newID(t), ids.DefaultCompanyID, f.product, number, expiry, cost)
		return err
	}
	// An implicit batch, and the same number received again.
	if err := batch(nil, nil, "0"); err != nil {
		t.Fatalf("implicit batch: %v", err)
	}
	if err := batch("B-001", "2027-03-31", "550"); err != nil {
		t.Fatalf("same batch number again: %v", err)
	}
	wantConstraint(t, batch("B-002", nil, "1"), "stock_batches_batch_number_complete")
	wantConstraint(t, batch(nil, "2027-03-31", "1"), "stock_batches_batch_number_complete")
	wantConstraint(t, batch(" B-002", "2027-03-31", "1"), "stock_batches_batch_number_trimmed")
	wantConstraint(t, batch("", "2027-03-31", "1"), "stock_batches_batch_number_length")
	wantConstraint(t, batch(nil, nil, "-1"), "stock_batches_batch_unit_cost_non_negative")

	// A movement's warehouse, company, product, and batch must belong together.
	otherWarehouse := f
	otherWarehouse.warehouse = newID(t)
	wantConstraint(t, otherWarehouse.move("1", "1", "receipt"), "stock_movements_warehouse_id_company_id_fkey")
	otherProduct := f
	otherProduct.product = newID(t)
	wantConstraint(t, otherProduct.move("1", "1", "receipt"), "stock_movements_batch_id_company_id_product_id_fkey")
}

// The function created by the masterdata migration locks a product's smallest
// unit once the product has a movement.
func TestStock_LocksTheSmallestUnitOfAMovedProduct(t *testing.T) {
	f := newStockFixture(t)
	hasMovements := func() bool {
		t.Helper()
		var has bool
		if err := f.pool.QueryRow(context.Background(),
			`SELECT ms_product_has_stock_movements($1)`, f.product).Scan(&has); err != nil {
			t.Fatalf("call guard: %v", err)
		}
		return has
	}
	if hasMovements() {
		t.Fatal("a product without movements must answer false")
	}
	if err := f.move("1", "500", "receipt"); err != nil {
		t.Fatalf("receive: %v", err)
	}
	if !hasMovements() {
		t.Fatal("a product with a movement must answer true")
	}
}
