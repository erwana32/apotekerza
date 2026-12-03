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

// beforeCategoriesAndUnits is the last migration before the one under test: the
// table prefix rename. The next migration turns the free-text `category` and
// `unit_name` into the two masters.
const beforeCategoriesAndUnits int64 = 20261203090000

// TestMigration_CategoriesAndUnits_CopiesFreeTextValues runs the migration over a
// database that already holds free-text categories and unit names, the way an
// installation that used Prompt 1.5 does, and checks every rule of docs/modules/
// masterdata.md ("Migration of existing free-text values").
func TestMigration_CategoriesAndUnits_CopiesFreeTextValues(t *testing.T) {
	ctx := context.Background()
	pool, dsn := testutil.NewEmptyDatabase(t)
	if err := testutil.MigrateUpTo(ctx, dsn, beforeCategoriesAndUnits); err != nil {
		t.Fatalf("migrate to the version before: %v", err)
	}

	// A second company exists before the migration: it gets the starter units too.
	secondCompany := uuid.New()
	mustExec(t, pool, `INSERT INTO ms_companies (id, name) VALUES ($1, 'Apotek Uji Kedua')`, secondCompany)

	base := time.Date(2026, 12, 1, 8, 0, 0, 0, time.UTC)
	at := func(minutes int) time.Time { return base.Add(time.Duration(minutes) * time.Minute) }

	// Products, oldest first. Two spellings of one category, one blank, one none.
	pObatBebas := insertLegacyProduct(t, pool, "OB-001", "Obat Bebas", at(1))
	pObatBebasLower := insertLegacyProduct(t, pool, "OB-002", "  obat bebas ", at(2))
	pFlu := insertLegacyProduct(t, pool, "OB-003", "Flu & Batuk", at(3))
	pNone := insertLegacyProduct(t, pool, "OB-004", "", at(4))
	pNull := insertLegacyProduct(t, pool, "OB-005", "", at(5))
	mustExec(t, pool, `UPDATE ms_products SET category = NULL WHERE id = $1`, pNull)

	// Units: "tablet" is a starter unit in another case; "Botol Kecil" is not in
	// the starter list and is spelled two ways by two products.
	insertLegacyUnit(t, pool, pObatBebas, "Tablet", 1, at(1))
	insertLegacyUnit(t, pool, pObatBebas, "Strip", 10, at(1))
	insertLegacyUnit(t, pool, pObatBebasLower, "tablet", 1, at(2))
	insertLegacyUnit(t, pool, pObatBebasLower, "Botol Kecil", 5, at(2))
	insertLegacyUnit(t, pool, pFlu, "BOTOL KECIL", 1, at(3))
	insertLegacyUnit(t, pool, pNone, "Pcs", 1, at(4))
	insertLegacyUnit(t, pool, pNull, "Pcs", 1, at(5))

	if err := testutil.MigrateUp(ctx, dsn); err != nil {
		t.Fatalf("migrate the rest: %v", err)
	}

	t.Run("units: the starter list for every company, plus one new name with the first spelling", func(t *testing.T) {
		if got := countRows(t, pool, `SELECT count(*) FROM ms_units WHERE company_id = $1`, ids.DefaultCompanyID); got != 21 {
			t.Fatalf("units of the default company = %d, want 20 starter + 1 copied", got)
		}
		if got := countRows(t, pool, `SELECT count(*) FROM ms_units WHERE company_id = $1`, secondCompany); got != 20 {
			t.Fatalf("units of the second company = %d, want the 20 starter units", got)
		}
		if got := countRows(t, pool, `SELECT count(*) FROM ms_units WHERE company_id = $1 AND lower(name) = 'botol kecil'`, ids.DefaultCompanyID); got != 1 {
			t.Fatalf("'botol kecil' appears %d times, want once (two spellings are one unit)", got)
		}
		if name := scalarText(t, pool, `SELECT name FROM ms_units WHERE company_id = $1 AND lower(name) = 'botol kecil'`, ids.DefaultCompanyID); name != "Botol Kecil" {
			t.Fatalf("copied unit = %q, want the first spelling seen (Botol Kecil)", name)
		}
		if got := countRows(t, pool, `SELECT count(*) FROM ms_units WHERE company_id = $1 AND name = 'tablet'`, ids.DefaultCompanyID); got != 0 {
			t.Fatalf("a starter unit was copied again in another case")
		}
		if got := countRows(t, pool, `SELECT count(*) FROM ms_units WHERE NOT is_active`); got != 0 {
			t.Fatalf("%d units were created inactive", got)
		}
	})

	t.Run("product units: every row refers to a unit, starter spelling reused", func(t *testing.T) {
		if got := countRows(t, pool, `SELECT count(*) FROM ms_product_units WHERE unit_id IS NULL`); got != 0 {
			t.Fatalf("%d product units have no unit_id", got)
		}
		name := func(product uuid.UUID, factor int) string {
			return scalarText(t, pool, `
				SELECT u.name FROM ms_product_units pu JOIN ms_units u ON u.id = pu.unit_id
				WHERE pu.product_id = $1 AND pu.conversion_factor = $2`, product, factor)
		}
		if got := name(pObatBebasLower, 1); got != "Tablet" {
			t.Fatalf("'tablet' maps to %q, want the starter spelling Tablet", got)
		}
		if got := name(pObatBebasLower, 5); got != "Botol Kecil" {
			t.Fatalf("Botol Kecil row maps to %q", got)
		}
		if got := name(pFlu, 1); got != "Botol Kecil" {
			t.Fatalf("'BOTOL KECIL' maps to %q, want the first spelling Botol Kecil", got)
		}
		if got := name(pObatBebas, 10); got != "Strip" {
			t.Fatalf("Strip row maps to %q", got)
		}
	})

	t.Run("categories: distinct, first spelling, linked, blanks ignored", func(t *testing.T) {
		if got := countRows(t, pool, `SELECT count(*) FROM ms_product_categories`); got != 2 {
			t.Fatalf("categories = %d, want 2 (Obat Bebas, Flu & Batuk)", got)
		}
		if got := countRows(t, pool, `SELECT count(*) FROM ms_product_categories WHERE company_id <> $1`, ids.DefaultCompanyID); got != 0 {
			t.Fatalf("a copied category belongs to a company other than the default")
		}
		if name := scalarText(t, pool, `SELECT name FROM ms_product_categories WHERE lower(name) = 'obat bebas'`); name != "Obat Bebas" {
			t.Fatalf("category = %q, want the first spelling (Obat Bebas)", name)
		}
		categoryOf := func(product uuid.UUID) int {
			return countRows(t, pool, `SELECT count(*) FROM ms_products_categories WHERE product_id = $1`, product)
		}
		if categoryOf(pObatBebas) != 1 || categoryOf(pObatBebasLower) != 1 || categoryOf(pFlu) != 1 {
			t.Fatal("a product with a free-text category was not linked to exactly one category")
		}
		if categoryOf(pNone) != 0 || categoryOf(pNull) != 0 {
			t.Fatal("a blank or missing category produced a link")
		}
		same := countRows(t, pool, `
			SELECT count(DISTINCT category_id) FROM ms_products_categories WHERE product_id IN ($1, $2)`,
			pObatBebas, pObatBebasLower)
		if same != 1 {
			t.Fatalf("two spellings of one category link to %d categories, want 1", same)
		}
	})

	t.Run("the free-text columns and their objects are gone", func(t *testing.T) {
		if got := countRows(t, pool, `
			SELECT count(*) FROM information_schema.columns
			WHERE table_schema = 'public'
			  AND ((table_name = 'ms_products' AND column_name = 'category')
			    OR (table_name = 'ms_product_units' AND column_name = 'unit_name'))`); got != 0 {
			t.Fatalf("%d free-text columns are left", got)
		}
		if got := countRows(t, pool, `
			SELECT count(*) FROM pg_indexes
			WHERE indexname = 'ms_product_units_product_id_unit_name_key'`); got != 0 {
			t.Fatal("the unit_name unique index is left")
		}
		if got := countRows(t, pool, `
			SELECT count(*) FROM pg_indexes
			WHERE indexname = 'ms_product_units_product_id_unit_id_key'`); got != 1 {
			t.Fatal("the unit_id unique index is missing")
		}
		if got := countRows(t, pool, `SELECT count(*) FROM pg_proc WHERE proname = 'ms_migration_new_uuid_v7'`); got != 0 {
			t.Fatal("the temporary uuid helper was not dropped")
		}
	})

	t.Run("generated ids are UUIDv7", func(t *testing.T) {
		if got := countRows(t, pool, `
			SELECT count(*) FROM (
				SELECT id FROM ms_units UNION ALL SELECT id FROM ms_product_categories
			) x WHERE substr(id::text, 15, 1) <> '7'`); got != 0 {
			t.Fatalf("%d migrated ids are not version 7", got)
		}
	})

	t.Run("permissions: the codes were renamed and the new ones are granted", func(t *testing.T) {
		if got := countRows(t, pool, `SELECT count(*) FROM id_group_permissions WHERE permission LIKE 'masterdata.%' OR permission LIKE 'identity.%'`); got != 0 {
			t.Fatalf("%d permissions still use a full module name", got)
		}
		for _, permission := range []string{"ms.product.read", "ms.category.read", "ms.category.write", "ms.unit.read", "ms.unit.write", "id.user.write"} {
			if got := countRows(t, pool, `SELECT count(*) FROM id_group_permissions WHERE permission = $1`, permission); got != 1 {
				t.Fatalf("permission %s granted %d times, want once", permission, got)
			}
		}
	})
}

func mustExec(t *testing.T, pool *pgxpool.Pool, sql string, args ...any) {
	t.Helper()
	if _, err := pool.Exec(context.Background(), sql, args...); err != nil {
		t.Fatalf("exec %q: %v", sql, err)
	}
}

func countRows(t *testing.T, pool *pgxpool.Pool, sql string, args ...any) int {
	t.Helper()
	var n int
	if err := pool.QueryRow(context.Background(), sql, args...).Scan(&n); err != nil {
		t.Fatalf("count %q: %v", sql, err)
	}
	return n
}

func scalarText(t *testing.T, pool *pgxpool.Pool, sql string, args ...any) string {
	t.Helper()
	var v string
	if err := pool.QueryRow(context.Background(), sql, args...).Scan(&v); err != nil {
		t.Fatalf("query %q: %v", sql, err)
	}
	return v
}

// insertLegacyProduct writes a product the way the schema looked before the
// migration: with the free-text category column.
func insertLegacyProduct(t *testing.T, pool *pgxpool.Pool, code, category string, createdAt time.Time) uuid.UUID {
	t.Helper()
	id, err := uuid.NewV7()
	if err != nil {
		t.Fatalf("uuid: %v", err)
	}
	mustExec(t, pool, `
		INSERT INTO ms_products (id, code, name, product_type, category, created_at)
		VALUES ($1, $2, $3, 'general_goods', $4, $5)`, id, code, "Produk "+code, category, createdAt)
	return id
}

// insertLegacyUnit writes a product unit with the free-text unit_name column.
func insertLegacyUnit(t *testing.T, pool *pgxpool.Pool, productID uuid.UUID, name string, factor int, createdAt time.Time) {
	t.Helper()
	id, err := uuid.NewV7()
	if err != nil {
		t.Fatalf("uuid: %v", err)
	}
	mustExec(t, pool, `
		INSERT INTO ms_product_units (id, product_id, unit_name, conversion_factor, created_at)
		VALUES ($1, $2, $3, $4, $5)`, id, productID, name, factor, createdAt)
}
