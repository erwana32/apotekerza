//go:build integration

package testutil_test

import (
	"context"
	"testing"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/erwana32/apotekerza/internal/platform/ids"
	"github.com/erwana32/apotekerza/internal/platform/testutil"
)

// beforeWarehousesAndRacks is the last migration before the one under test: the
// product categories and units. The next migration turns the free-text `rack`
// into the two masters.
const beforeWarehousesAndRacks int64 = 20261203100000

// TestMigration_WarehousesAndRacks_CopiesFreeTextRacks runs the migration over a
// database that already holds free-text racks, the way an installation that used
// Prompt 1.7 does, and checks every rule of docs/modules/masterdata.md
// ("Migration of existing free-text racks").
func TestMigration_WarehousesAndRacks_CopiesFreeTextRacks(t *testing.T) {
	ctx := context.Background()
	pool, dsn := testutil.NewEmptyDatabase(t)
	if err := testutil.MigrateUpTo(ctx, dsn, beforeWarehousesAndRacks); err != nil {
		t.Fatalf("migrate to the version before: %v", err)
	}

	// A second company exists before the migration: it gets its own default
	// warehouse too.
	secondCompany := uuid.New()
	mustExec(t, pool, `INSERT INTO ms_companies (id, name) VALUES ($1, 'Apotek Uji Kedua')`, secondCompany)

	base := time.Date(2026, 12, 1, 8, 0, 0, 0, time.UTC)
	at := func(minutes int) time.Time { return base.Add(time.Duration(minutes) * time.Minute) }

	// Products, oldest first. Two spellings of one rack, one blank, one none.
	pA1 := insertLegacyRackedProduct(t, pool, "OB-001", "Rak A1", at(1))
	pA1Lower := insertLegacyRackedProduct(t, pool, "OB-002", "  rak a1 ", at(2))
	pB2 := insertLegacyRackedProduct(t, pool, "OB-003", "Rak B2", at(3))
	pBlank := insertLegacyRackedProduct(t, pool, "OB-004", "", at(4))
	pNull := insertLegacyRackedProduct(t, pool, "OB-005", "", at(5))
	mustExec(t, pool, `UPDATE ms_products SET rack = NULL WHERE id = $1`, pNull)

	if err := testutil.MigrateUp(ctx, dsn); err != nil {
		t.Fatalf("migrate the rest: %v", err)
	}

	t.Run("warehouses: one default per company, named Gudang Utama", func(t *testing.T) {
		for _, company := range []uuid.UUID{ids.DefaultCompanyID, secondCompany} {
			if got := countRows(t, pool, `SELECT count(*) FROM ms_warehouses WHERE company_id = $1`, company); got != 1 {
				t.Fatalf("warehouses of the company = %d, want 1", got)
			}
			name := scalarText(t, pool, `SELECT name FROM ms_warehouses WHERE company_id = $1`, company)
			if name != "Gudang Utama" {
				t.Fatalf("default warehouse = %q, want Gudang Utama", name)
			}
			defaults := countRows(t, pool, `SELECT count(*) FROM ms_warehouses WHERE company_id = $1 AND is_default`, company)
			if defaults != 1 {
				t.Fatalf("default warehouses = %d, want 1", defaults)
			}
			active := countRows(t, pool, `SELECT count(*) FROM ms_warehouses WHERE company_id = $1 AND is_active`, company)
			if active != 1 {
				t.Fatalf("active warehouses = %d, want 1", active)
			}
		}
	})

	t.Run("racks: distinct, first spelling, for the default company", func(t *testing.T) {
		if got := countRows(t, pool, `SELECT count(*) FROM ms_racks`); got != 2 {
			t.Fatalf("racks = %d, want 2 (Rak A1, Rak B2)", got)
		}
		if got := countRows(t, pool, `SELECT count(*) FROM ms_racks WHERE company_id <> $1`, ids.DefaultCompanyID); got != 0 {
			t.Fatalf("a copied rack belongs to a company other than the default")
		}
		if got := countRows(t, pool, `SELECT count(*) FROM ms_racks WHERE lower(name) = 'rak a1'`); got != 1 {
			t.Fatalf("'rak a1' appears %d times, want once (two spellings are one rack)", got)
		}
		if name := scalarText(t, pool, `SELECT name FROM ms_racks WHERE lower(name) = 'rak a1'`); name != "Rak A1" {
			t.Fatalf("copied rack = %q, want the first spelling seen (Rak A1)", name)
		}
		if got := countRows(t, pool, `SELECT count(*) FROM ms_racks WHERE NOT is_active`); got != 0 {
			t.Fatalf("%d racks were created inactive", got)
		}
	})

	t.Run("products: every named rack is linked, blanks ignored", func(t *testing.T) {
		rackOf := func(product uuid.UUID) string {
			return scalarText(t, pool, `
				SELECT r.name FROM ms_products p JOIN ms_racks r ON r.id = p.rack_id
				WHERE p.id = $1`, product)
		}
		if got := rackOf(pA1); got != "Rak A1" {
			t.Fatalf("rack of the first product = %q, want Rak A1", got)
		}
		if got := rackOf(pA1Lower); got != "Rak A1" {
			t.Fatalf("rack of the second spelling = %q, want Rak A1", got)
		}
		if got := rackOf(pB2); got != "Rak B2" {
			t.Fatalf("rack of the third product = %q, want Rak B2", got)
		}
		if got := countRows(t, pool, `SELECT count(*) FROM ms_products WHERE id IN ($1, $2) AND rack_id IS NULL`, pBlank, pNull); got != 2 {
			t.Fatalf("a blank or missing rack produced a link")
		}
		same := countRows(t, pool, `
			SELECT count(DISTINCT rack_id) FROM ms_products WHERE id IN ($1, $2)`,
			pA1, pA1Lower)
		if same != 1 {
			t.Fatalf("two spellings of one rack link to %d racks, want 1", same)
		}
	})

	t.Run("the free-text column and its objects are gone", func(t *testing.T) {
		if got := countRows(t, pool, `
			SELECT count(*) FROM information_schema.columns
			WHERE table_schema = 'public' AND table_name = 'ms_products' AND column_name = 'rack'`); got != 0 {
			t.Fatalf("%d free-text columns are left", got)
		}
		if got := countRows(t, pool, `SELECT count(*) FROM pg_indexes WHERE indexname = 'ms_products_rack_id_idx'`); got != 1 {
			t.Fatal("the rack_id index is missing")
		}
		if got := countRows(t, pool, `SELECT count(*) FROM pg_proc WHERE proname = 'ms_migration_new_uuid_v7'`); got != 0 {
			t.Fatal("the temporary uuid helper was not dropped")
		}
	})

	t.Run("generated ids are UUIDv7", func(t *testing.T) {
		if got := countRows(t, pool, `
			SELECT count(*) FROM (
				SELECT id FROM ms_racks UNION ALL SELECT id FROM ms_warehouses
			) x WHERE substr(id::text, 15, 1) <> '7'`); got != 0 {
			t.Fatalf("%d migrated ids are not version 7", got)
		}
	})

	t.Run("permissions: the four new codes are granted", func(t *testing.T) {
		for _, permission := range []string{"ms.warehouse.read", "ms.warehouse.write", "ms.rack.read", "ms.rack.write"} {
			if got := countRows(t, pool, `SELECT count(*) FROM id_group_permissions WHERE permission = $1`, permission); got != 1 {
				t.Fatalf("permission %s granted %d times, want once", permission, got)
			}
		}
	})
}

// insertLegacyRackedProduct writes a product the way the schema looked before
// the migration: with the free-text rack column.
func insertLegacyRackedProduct(t *testing.T, pool *pgxpool.Pool, code, rack string, createdAt time.Time) uuid.UUID {
	t.Helper()
	id, err := uuid.NewV7()
	if err != nil {
		t.Fatalf("uuid: %v", err)
	}
	mustExec(t, pool, `
		INSERT INTO ms_products (id, code, name, product_type, rack, created_at)
		VALUES ($1, $2, $3, 'general_goods', $4, $5)`, id, code, "Produk "+code, rack, createdAt)
	return id
}
