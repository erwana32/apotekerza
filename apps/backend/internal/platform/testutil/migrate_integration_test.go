//go:build integration

package testutil_test

import (
	"context"
	"errors"
	"os"
	"testing"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5/pgconn"

	"github.com/erwana32/apotekerza/internal/platform/ids"
	"github.com/erwana32/apotekerza/internal/platform/testutil"
)

// TestMain stops the package's shared PostgreSQL container after the tests.
func TestMain(m *testing.M) { os.Exit(testutil.RunMain(m)) }

// TestMigrateUp_SeedsDefaultCompany guards the two halves of the "Default
// company id" decision (docs/modules/masterdata.md): the SQL literal in the
// migration and ids.DefaultCompanyID must agree, and the seed must hold invented
// placeholders, not real data.
func TestMigrateUp_SeedsDefaultCompany(t *testing.T) {
	ctx := context.Background()
	pool := testutil.NewDatabase(t)

	var count int
	if err := pool.QueryRow(ctx, `SELECT count(*) FROM ms_companies`).Scan(&count); err != nil {
		t.Fatalf("count companies: %v", err)
	}
	if count != 1 {
		t.Fatalf("companies = %d, want exactly the seeded default", count)
	}

	var (
		id       uuid.UUID
		name     string
		licence  *string
		apj      *string
		sipa     *string
		stra     *string
		parentID *uuid.UUID
		isActive bool
	)
	err := pool.QueryRow(ctx,
		`SELECT id, name, licence_number, pharmacist_in_charge,
		        pharmacist_sipa_number, pharmacist_stra_number, parent_id, is_active
		 FROM ms_companies`).
		Scan(&id, &name, &licence, &apj, &sipa, &stra, &parentID, &isActive)
	if err != nil {
		t.Fatalf("read seeded company: %v", err)
	}
	if id != ids.DefaultCompanyID {
		t.Fatalf("seeded company id = %s, want ids.DefaultCompanyID %s", id, ids.DefaultCompanyID)
	}
	if name != "Apotek Erza" {
		t.Fatalf("seeded name = %q, want the invented placeholder", name)
	}
	if licence == nil || *licence != "SIA-0000/CONTOH/2026" {
		t.Fatalf("seeded licence = %v, want the invented placeholder", licence)
	}
	if apj == nil || *apj != "apt. Contoh Nama, S.Farm." {
		t.Fatalf("seeded APJ = %v, want the invented placeholder", apj)
	}
	if sipa == nil || *sipa != "SIPA-CONTOH-0001" {
		t.Fatalf("seeded SIPA = %v, want the invented placeholder", sipa)
	}
	if stra == nil || *stra != "STRA-CONTOH-0001" {
		t.Fatalf("seeded STRA = %v, want the invented placeholder", stra)
	}
	if parentID != nil {
		t.Fatalf("seeded parent_id = %s, want NULL for the first pharmacy", parentID)
	}
	if !isActive {
		t.Fatal("seeded company must be active")
	}
}

// TestMigrateUp_AddsCompanyForeignKeys proves the foreign keys were added after
// the backfill: a company id that has no row is refused, and the seeded default
// is accepted.
func TestMigrateUp_AddsCompanyForeignKeys(t *testing.T) {
	ctx := context.Background()
	pool := testutil.NewDatabase(t)

	tests := []struct {
		name       string
		statement  string
		id         uuid.UUID
		constraint string
	}{
		{
			name: "user",
			statement: `INSERT INTO id_users
				(id, company_id, username, password_hash, display_name)
				VALUES ($1, $2, 'pengguna.uji', 'argon2id$placeholder', 'Pengguna Uji')`,
			id:         newID(t),
			constraint: "id_users_company_id_fkey",
		},
		{
			name: "audit event",
			statement: `INSERT INTO id_audit_log
				(id, company_id, action, entity, entity_id)
				VALUES ($1, $2, 'create', 'company', $1)`,
			id:         newID(t),
			constraint: "id_audit_log_company_id_fkey",
		},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			_, err := pool.Exec(ctx, tt.statement, tt.id, newID(t))
			var pgErr *pgconn.PgError
			if !errors.As(err, &pgErr) || pgErr.Code != "23503" || pgErr.ConstraintName != tt.constraint {
				t.Fatalf("unknown company: want foreign key %s, got %v", tt.constraint, err)
			}
		})
	}

	// The seeded default is a real row, so the same insert succeeds.
	if _, err := pool.Exec(ctx,
		`INSERT INTO id_users (id, company_id, username, password_hash, display_name)
		 VALUES ($1, $2, 'pengguna.uji', 'argon2id$placeholder', 'Pengguna Uji')`,
		newID(t), ids.DefaultCompanyID,
	); err != nil {
		t.Fatalf("insert user in the default company: %v", err)
	}
}

// TestMigrateUp_EnforcesContactAndTaxRuleRules exercises the CHECK and unique
// constraints added with contacts and tax rules.
func TestMigrateUp_EnforcesContactAndTaxRuleRules(t *testing.T) {
	ctx := context.Background()
	pool := testutil.NewDatabase(t)

	// A supplier that is also a PBF, a customer, and a contact that is both are
	// accepted.
	for _, contact := range []struct{ supplier, customer, pbf bool }{
		{true, false, true},
		{false, true, false},
		{true, true, false},
	} {
		if _, err := pool.Exec(ctx,
			`INSERT INTO ms_contacts (id, is_supplier, is_customer, is_pbf, name)
			 VALUES ($1, $2, $3, $4, 'Kontak Uji')`,
			newID(t), contact.supplier, contact.customer, contact.pbf,
		); err != nil {
			t.Fatalf("insert contact %+v: %v", contact, err)
		}
	}

	// A contact must have at least one role.
	_, err := pool.Exec(ctx,
		`INSERT INTO ms_contacts (id, name) VALUES ($1, 'Kontak Uji')`,
		newID(t))
	requirePgError(t, err, "23514", "ms_contacts_role_present")

	// PBF implies supplier.
	_, err = pool.Exec(ctx,
		`INSERT INTO ms_contacts (id, is_customer, is_pbf, name)
		 VALUES ($1, true, true, 'Kontak Uji')`,
		newID(t))
	requirePgError(t, err, "23514", "ms_contacts_pbf_requires_supplier")

	// A tax rule accepts 11%, refuses 101%, and its name is unique
	// case-insensitively.
	if _, err := pool.Exec(ctx,
		`INSERT INTO ms_tax_rules (id, name, rate_percent)
		 VALUES ($1, 'PPN 11%', '11.00')`,
		newID(t),
	); err != nil {
		t.Fatalf("insert tax rule: %v", err)
	}
	_, err = pool.Exec(ctx,
		`INSERT INTO ms_tax_rules (id, name, rate_percent)
		 VALUES ($1, 'PPN 101%', '101.00')`,
		newID(t))
	requirePgError(t, err, "23514", "ms_tax_rules_rate_percent_range")

	_, err = pool.Exec(ctx,
		`INSERT INTO ms_tax_rules (id, name, rate_percent)
		 VALUES ($1, 'ppn 11%', '11.00')`,
		newID(t))
	requirePgError(t, err, "23505", "ms_tax_rules_name_key")
}

// newID returns a UUIDv7 for test rows.
func newID(t *testing.T) uuid.UUID {
	t.Helper()
	id, err := uuid.NewV7()
	if err != nil {
		t.Fatalf("generate uuid: %v", err)
	}
	return id
}

// TestMigrateUp_EnforcesProductUnitRules exercises the unit table's shape: one
// smallest unit per product, one row per unit of the unit master, whole positive
// factors, and non-negative prices. The unit name itself is a rule of the master
// (ms_units), checked in TestMigrateUp_EnforcesUnitMasterRules.
func TestMigrateUp_EnforcesProductUnitRules(t *testing.T) {
	ctx := context.Background()
	pool := testutil.NewDatabase(t)

	productID := newID(t)
	if _, err := pool.Exec(ctx,
		`INSERT INTO ms_products (id, code, name, product_type, drug_class)
		 VALUES ($1, 'OBT-0200', 'Obat Uji Unit', 'drug', 'otc')`, productID); err != nil {
		t.Fatalf("insert product: %v", err)
	}

	// A row refers to a unit of the master by id; the migration seeded the starter
	// list, so a test names the unit and looks the id up (case-insensitively).
	insertUnit := func(name string, factor int, price string) error {
		_, err := pool.Exec(ctx,
			`INSERT INTO ms_product_units
			    (id, product_id, unit_id, conversion_factor, selling_price_amount)
			 VALUES ($1, $2,
			         (SELECT id FROM ms_units WHERE company_id = $3 AND lower(name) = lower($4)),
			         $5, $6)`,
			newID(t), productID, ids.DefaultCompanyID, name, factor, price)
		return err
	}

	for _, unit := range []struct {
		name   string
		factor int
		price  string
	}{
		{"Tablet", 1, "500.00"},
		{"Strip", 2, "1000.00"},
		{"Box", 10, "5000.00"},
	} {
		if err := insertUnit(unit.name, unit.factor, unit.price); err != nil {
			t.Fatalf("insert unit %s: %v", unit.name, err)
		}
	}

	// Only one smallest unit.
	requirePgError(t, insertUnit("Lembar", 1, "500.00"), "23505",
		"ms_product_units_product_id_smallest_key")

	// A unit of the master is used once per product, whatever its spelling.
	requirePgError(t, insertUnit("tablet", 3, "500.00"), "23505",
		"ms_product_units_product_id_unit_id_key")

	// A row must refer to a unit.
	requirePgError(t, insertUnit("Tidak Ada", 4, "500.00"), "23502", "")

	// The factor is a whole number >= 1; the service requires >= 2 for tiers.
	requirePgError(t, insertUnit("Botol", 0, "500.00"), "23514",
		"ms_product_units_conversion_factor_positive")

	// A price is never negative.
	requirePgError(t, insertUnit("Sachet", 5, "-1.00"), "23514",
		"ms_product_units_selling_price_amount_non_negative")
}

// TestMigrateUp_EnforcesUnitMasterRules exercises the shape of the two small
// masters: a trimmed name of 1 to 60 characters, unique per company
// case-insensitively, the same for categories and units.
func TestMigrateUp_EnforcesUnitMasterRules(t *testing.T) {
	ctx := context.Background()
	pool := testutil.NewDatabase(t)

	for _, table := range []string{"ms_units", "ms_product_categories"} {
		insert := func(company any, name string) error {
			_, err := pool.Exec(ctx,
				`INSERT INTO `+table+` (id, company_id, name) VALUES ($1, $2, $3)`, newID(t), company, name)
			return err
		}
		if err := insert(ids.DefaultCompanyID, "Nama Uji "+table); err != nil {
			t.Fatalf("%s insert: %v", table, err)
		}
		requirePgError(t, insert(ids.DefaultCompanyID, "nama uji "+table), "23505", table+"_company_id_lower_name_key")
		requirePgError(t, insert(ids.DefaultCompanyID, " Spasi"), "23514", table+"_name_trimmed")
		requirePgError(t, insert(ids.DefaultCompanyID, "   "), "23514", table+"_name_not_blank")
		requirePgError(t, insert(ids.DefaultCompanyID, repeatString("a", 61)), "23514", table+"_name_length")
		requirePgError(t, insert(newID(t), "Tanpa Perusahaan"), "23503", table+"_company_id_fkey")
	}
}

func repeatString(s string, n int) string {
	out := ""
	for i := 0; i < n; i++ {
		out += s
	}
	return out
}

// TestMasterdataProductHasStockMovements_ReadsTheInventoryTableWhenPresent
// guards the function that decides whether a product's smallest unit is locked.
// stock_movements does not exist until Phase 2, so the test creates a
// stub with the documented product_id column in its cloned database.
func TestMasterdataProductHasStockMovements_ReadsTheInventoryTableWhenPresent(t *testing.T) {
	ctx := context.Background()
	pool := testutil.NewDatabase(t)

	var inventoryTableExists bool
	if err := pool.QueryRow(ctx,
		`SELECT to_regclass('public.inventory_stock_movements') IS NOT NULL`).
		Scan(&inventoryTableExists); err != nil {
		t.Fatalf("check inventory table: %v", err)
	}
	if inventoryTableExists {
		t.Skip("stock_movements exists; its own tests cover this guard")
	}

	productID := newID(t)
	if _, err := pool.Exec(ctx,
		`INSERT INTO ms_products (id, code, name, product_type, drug_class)
		 VALUES ($1, 'OBT-0201', 'Obat Uji Guard', 'drug', 'otc')`, productID); err != nil {
		t.Fatalf("insert product: %v", err)
	}

	hasMovements := func(productID uuid.UUID) bool {
		t.Helper()
		var has bool
		if err := pool.QueryRow(ctx,
			`SELECT ms_product_has_stock_movements($1)`, productID).Scan(&has); err != nil {
			t.Fatalf("call guard: %v", err)
		}
		return has
	}

	if hasMovements(productID) {
		t.Fatal("without the inventory table the guard must answer false")
	}

	if _, err := pool.Exec(ctx, `CREATE TABLE stock_movements (product_id uuid NOT NULL)`); err != nil {
		t.Fatalf("create stub inventory table: %v", err)
	}
	if _, err := pool.Exec(ctx,
		`INSERT INTO stock_movements (product_id) VALUES ($1)`, productID); err != nil {
		t.Fatalf("insert stub movement: %v", err)
	}
	if !hasMovements(productID) {
		t.Fatal("with a movement for the product the guard must answer true")
	}

	otherProductID := newID(t)
	if _, err := pool.Exec(ctx,
		`INSERT INTO ms_products (id, code, name, product_type, drug_class)
		 VALUES ($1, 'OBT-0202', 'Obat Uji Lain', 'drug', 'otc')`, otherProductID); err != nil {
		t.Fatalf("insert other product: %v", err)
	}
	if hasMovements(otherProductID) {
		t.Fatal("a product without movements must answer false")
	}
}

// requirePgError asserts the SQLSTATE and constraint name of a database error.
func requirePgError(t *testing.T, err error, code, constraint string) {
	t.Helper()
	var pgErr *pgconn.PgError
	if !errors.As(err, &pgErr) || pgErr.Code != code || pgErr.ConstraintName != constraint {
		t.Fatalf("want SQLSTATE %s on %s, got %v", code, constraint, err)
	}
}

// TestMigrateUp_EnforcesProductRules exercises the product master's closed value
// sets and cross-field rules.
func TestMigrateUp_EnforcesProductRules(t *testing.T) {
	ctx := context.Background()
	pool := testutil.NewDatabase(t)

	ptr := func(value string) *string { return &value }
	otc, prescription, narcotic := "otc", "prescription", "narcotic"

	insert := func(code, name, productType string, drugClass *string, rx bool, het, minStock, maxStock, barcode *string) error {
		_, err := pool.Exec(ctx,
			`INSERT INTO ms_products
			    (id, code, name, product_type, drug_class, requires_prescription,
			     het_amount, min_stock, max_stock, barcode)
			 VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
			newID(t), code, name, productType, drugClass, rx, het, minStock, maxStock, barcode)
		return err
	}

	// Accepted: an ordinary drug, a prescription drug with the flag, a medical
	// device with HET, and two general goods without a barcode.
	valid := []struct {
		code, name, productType string
		drugClass               *string
		rx                      bool
		het, min, max, barcode  *string
	}{
		{"OBT-0001", "Obat Uji A", "drug", &otc, false, ptr("5000.00"), ptr("10.0000"), ptr("100.0000"), nil},
		{"OBT-0002", "Obat Uji B", "drug", &prescription, true, nil, nil, nil, nil},
		{"ALK-0001", "Alkes Uji", "medical_device", nil, false, ptr("50000.00"), nil, nil, ptr("8990000000001")},
		{"UMM-0001", "Barang Uji A", "general_goods", nil, false, nil, nil, nil, nil},
		{"UMM-0002", "Barang Uji B", "general_goods", nil, false, nil, nil, nil, nil},
		// The switch may be off for a controlled class (20261230230000).
		{"OBT-0011", "Obat Uji Tanpa Resep", "drug", &narcotic, false, nil, nil, nil, nil},
	}
	for _, product := range valid {
		if err := insert(product.code, product.name, product.productType, product.drugClass, product.rx,
			product.het, product.min, product.max, product.barcode); err != nil {
			t.Fatalf("insert %s: %v", product.code, err)
		}
	}

	invalid := []struct {
		name          string
		code          string
		productType   string
		drugClass     *string
		rx            bool
		het, min, max *string
		constraint    string
	}{
		{"drug without a class", "OBT-0010", "drug", nil, false, nil, nil, nil, "ms_products_drug_class_by_type"},
		{"non-drug with a class", "UMM-0010", "general_goods", &otc, false, nil, nil, nil, "ms_products_drug_class_by_type"},
		{"HET on general goods", "UMM-0011", "general_goods", nil, false, ptr("1000.00"), nil, nil, "ms_products_het_amount_product_type"},
		{"max below min", "OBT-0012", "drug", &otc, false, nil, ptr("10.0000"), ptr("5.0000"), "ms_products_stock_range"},
		{"deferred service type", "OBT-0013", "service", nil, false, nil, nil, nil, "ms_products_product_type_valid"},
		{"unknown drug class", "OBT-0014", "drug", ptr("herbal"), false, nil, nil, nil, "ms_products_drug_class_valid"},
	}
	for _, product := range invalid {
		t.Run(product.name, func(t *testing.T) {
			err := insert(product.code, "Produk Uji", product.productType, product.drugClass, product.rx,
				product.het, product.min, product.max, nil)
			requirePgError(t, err, "23514", product.constraint)
		})
	}

	// The SKU is unique; a second product with the same code is refused.
	if err := insert("OBT-0001", "Duplikat Uji", "drug", &otc, false, nil, nil, nil, nil); err != nil {
		requirePgError(t, err, "23505", "ms_products_code_key")
	} else {
		t.Fatal("duplicate code was accepted")
	}

	// One barcode per product.
	if err := insert("ALK-0002", "Alkes Uji B", "medical_device", nil, false, nil, nil, nil, ptr("8990000000001")); err != nil {
		requirePgError(t, err, "23505", "ms_products_barcode_key")
	} else {
		t.Fatal("duplicate barcode was accepted")
	}

	// A tax rule must exist; NULL means not taxable.
	_, err := pool.Exec(ctx,
		`INSERT INTO ms_products (id, code, name, product_type, drug_class, tax_rule_id)
		 VALUES ($1, 'OBT-0015', 'Obat Uji C', 'drug', 'otc', $2)`,
		newID(t), newID(t))
	requirePgError(t, err, "23503", "ms_products_tax_rule_id_fkey")

	// Negative purchase period and reference cost are refused.
	_, err = pool.Exec(ctx,
		`INSERT INTO ms_products (id, code, name, product_type, drug_class, buy_period_days)
		 VALUES ($1, 'OBT-0016', 'Obat Uji D', 'drug', 'otc', -1)`,
		newID(t))
	requirePgError(t, err, "23514", "ms_products_buy_period_days_non_negative")

	_, err = pool.Exec(ctx,
		`INSERT INTO ms_products (id, code, name, product_type, drug_class, reference_cost_amount)
		 VALUES ($1, 'OBT-0017', 'Obat Uji E', 'drug', 'otc', '-1.00')`,
		newID(t))
	requirePgError(t, err, "23514", "ms_products_reference_cost_amount_non_negative")
}
