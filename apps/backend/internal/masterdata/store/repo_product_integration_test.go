//go:build integration

package store_test

import (
	"context"
	"errors"
	"os"
	"testing"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/shopspring/decimal"

	"github.com/erwana32/apotekerza/internal/masterdata/store"
	"github.com/erwana32/apotekerza/internal/masterdata/store/gen"
	"github.com/erwana32/apotekerza/internal/platform/ids"
	"github.com/erwana32/apotekerza/internal/platform/testutil"
)

// TestMain stops the package's shared PostgreSQL container after the tests.
func TestMain(m *testing.M) { os.Exit(testutil.RunMain(m)) }

// newMigratedPool returns a pool on a fresh database cloned from the migrated
// template, so these tests exercise the schema that ships and never share rows.
func newMigratedPool(t *testing.T) *pgxpool.Pool {
	t.Helper()
	return testutil.NewDatabase(t)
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

// mustDecimal parses a decimal or fails the test.
func mustDecimal(t *testing.T, value string) decimal.Decimal {
	t.Helper()
	amount, err := decimal.NewFromString(value)
	if err != nil {
		t.Fatalf("parse decimal %q: %v", value, err)
	}
	return amount
}

// ptr returns a pointer to value, for the optional columns.
func ptr[T any](value T) *T { return &value }

// productParams returns a valid insert for a drug with an OTC class.
func productParams(t *testing.T, code, name string) gen.InsertProductParams {
	t.Helper()
	return gen.InsertProductParams{
		ID:                   newID(t),
		Code:                 code,
		Name:                 name,
		ProductType:          "drug",
		DrugClass:            ptr("otc"),
		RequiresPrescription: false,
		TracksBatch:          true,
		ReferenceCostAmount:  mustDecimal(t, "500.00"),
		BuyPeriodDays:        30,
		IsSold:               true,
	}
}

func TestProduct_InsertGetUpdateRoundTrip(t *testing.T) {
	ctx := context.Background()
	queries := store.New(newMigratedPool(t))

	taxRule, err := queries.InsertTaxRule(ctx, gen.InsertTaxRuleParams{
		ID: newID(t), Name: "PPN 11%", RatePercent: mustDecimal(t, "11.00"), IsActive: true,
	})
	if err != nil {
		t.Fatalf("insert tax rule: %v", err)
	}

	params := productParams(t, "OBT-0001", "Paracetamol 500 mg")
	params.Manufacturer = ptr("Pabrik Contoh")
	params.DrugClass = ptr("prescription")
	params.RequiresPrescription = true
	params.Barcode = ptr("8990000000001")
	params.TaxRuleID = &taxRule.ID
	params.HetAmount = ptr(mustDecimal(t, "1500.00"))
	params.MinStock = ptr(mustDecimal(t, "10.0000"))
	params.MaxStock = ptr(mustDecimal(t, "100.0000"))
	params.BuyPeriodDays = 14
	params.ActiveIngredient = ptr("Paracetamol")
	params.DosageForm = ptr("Tablet 500 mg")
	rack, err := queries.InsertRack(ctx, gen.InsertRackParams{
		ID: newID(t), CompanyID: ids.DefaultCompanyID, Name: "R1", IsActive: true,
	})
	if err != nil {
		t.Fatalf("insert rack: %v", err)
	}
	params.RackID = &rack.ID
	params.RegistrationNumber = ptr("DKL0000000000A1")
	params.Indication = ptr("Demam")
	params.Notes = ptr("Catatan uji")

	created, err := queries.InsertProduct(ctx, params)
	if err != nil {
		t.Fatalf("insert product: %v", err)
	}
	if created.Code != "OBT-0001" || created.ReferenceCost.StringFixed(2) != "500.00" {
		t.Fatalf("created product = %+v", created)
	}
	if created.HET == nil || created.HET.StringFixed(2) != "1500.00" {
		t.Fatalf("created HET = %v, want 1500.00", created.HET)
	}
	if created.MinStock == nil || created.MinStock.StringFixed(4) != "10.0000" {
		t.Fatalf("created min stock = %v, want 10.0000", created.MinStock)
	}
	if created.TaxRuleID == nil || *created.TaxRuleID != taxRule.ID {
		t.Fatalf("created tax rule = %v, want %s", created.TaxRuleID, taxRule.ID)
	}
	if created.DrugClass == nil || *created.DrugClass != "prescription" {
		t.Fatalf("created drug class = %v", created.DrugClass)
	}
	if created.CreatedAt.IsZero() {
		t.Fatal("created_at must be set by the database")
	}

	// Reading the row returns the same values, with exact decimals.
	stored, err := queries.GetProductByID(ctx, created.ID)
	if err != nil {
		t.Fatalf("get product: %v", err)
	}
	if stored.Name != "Paracetamol 500 mg" || stored.BuyPeriodDays != 14 {
		t.Fatalf("stored product = %+v", stored)
	}
	if stored.Barcode == nil || *stored.Barcode != "8990000000001" {
		t.Fatalf("stored barcode = %v", stored.Barcode)
	}

	// Deactivation sets is_sold false; the row stays readable (never deleted).
	var rackID *uuid.UUID
	if stored.Rack != nil {
		rackID = &stored.Rack.ID
	}
	update := gen.UpdateProductParams{
		ID: created.ID, Code: stored.Code, Name: stored.Name,
		Manufacturer: stored.Manufacturer, ProductType: string(stored.ProductType),
		DrugClass: ptr(string(*stored.DrugClass)), RequiresPrescription: stored.RequiresPrescription,
		TracksBatch: stored.TracksBatch, Barcode: stored.Barcode, TaxRuleID: stored.TaxRuleID,
		ReferenceCostAmount: stored.ReferenceCost.Decimal, HetAmount: ptr(stored.HET.Decimal),
		MinStock: ptr(stored.MinStock.Decimal), MaxStock: ptr(stored.MaxStock.Decimal),
		BuyPeriodDays: int32(stored.BuyPeriodDays), ActiveIngredient: stored.ActiveIngredient,
		DosageForm: stored.DosageForm, RackID: rackID,
		IsSold: false, RegistrationNumber: stored.RegistrationNumber,
		Indication: stored.Indication, Notes: stored.Notes,
	}
	updated, err := queries.UpdateProduct(ctx, update)
	if err != nil {
		t.Fatalf("update product: %v", err)
	}
	if updated.IsSold {
		t.Fatal("is_sold must be false after deactivation")
	}
	stillThere, err := queries.GetProductByID(ctx, created.ID)
	if err != nil {
		t.Fatalf("deactivated product must stay readable: %v", err)
	}
	if stillThere.IsSold {
		t.Fatal("deactivated product reads as sold")
	}
}

func TestProduct_ListSearchFilterAndKeysetPagination(t *testing.T) {
	ctx := context.Background()
	queries := store.New(newMigratedPool(t))

	for _, product := range []struct{ code, name, class string }{
		{"OBT-0001", "Paracetamol Uji", "otc"},
		{"OBT-0002", "Amoxicillin Uji", "prescription"},
		{"ALK-0001", "Masker Uji", ""},
	} {
		params := productParams(t, product.code, product.name)
		if product.class == "" {
			params.ProductType = "medical_device"
			params.DrugClass = nil
		} else {
			params.DrugClass = ptr(product.class)
			params.RequiresPrescription = product.class == "prescription"
		}
		if _, err := queries.InsertProduct(ctx, params); err != nil {
			t.Fatalf("insert %s: %v", product.code, err)
		}
	}

	page, err := queries.ListProducts(ctx, gen.ListProductsParams{PageSize: 2})
	if err != nil {
		t.Fatalf("list first page: %v", err)
	}
	if len(page) != 2 || page[0].Code != "ALK-0001" || page[1].Code != "OBT-0001" {
		t.Fatalf("first page = %+v", page)
	}

	next, err := queries.ListProducts(ctx, gen.ListProductsParams{
		AfterText: ptr(page[1].SortText), AfterNumber: &page[1].SortNumber, AfterCode: ptr(page[1].Code), PageSize: 2,
	})
	if err != nil {
		t.Fatalf("list second page: %v", err)
	}
	if len(next) != 1 || next[0].Code != "OBT-0002" {
		t.Fatalf("second page = %+v", next)
	}

	searched, err := queries.ListProducts(ctx, gen.ListProductsParams{
		Search: ptr("amoxicillin"), PageSize: 10,
	})
	if err != nil {
		t.Fatalf("search: %v", err)
	}
	if len(searched) != 1 || searched[0].Code != "OBT-0002" {
		t.Fatalf("search result = %+v", searched)
	}

	devices, err := queries.ListProducts(ctx, gen.ListProductsParams{
		ProductType: ptr("medical_device"), PageSize: 10,
	})
	if err != nil {
		t.Fatalf("filter product type: %v", err)
	}
	if len(devices) != 1 || devices[0].Code != "ALK-0001" {
		t.Fatalf("medical device result = %+v", devices)
	}

	prescription, err := queries.ListProducts(ctx, gen.ListProductsParams{
		DrugClass: ptr("prescription"), PageSize: 10,
	})
	if err != nil {
		t.Fatalf("filter drug class: %v", err)
	}
	if len(prescription) != 1 || prescription[0].Code != "OBT-0002" {
		t.Fatalf("prescription result = %+v", prescription)
	}
}

func TestProduct_DuplicateCodeAndNotFound(t *testing.T) {
	ctx := context.Background()
	queries := store.New(newMigratedPool(t))

	if _, err := queries.InsertProduct(ctx, productParams(t, "OBT-0001", "Obat Uji")); err != nil {
		t.Fatalf("insert product: %v", err)
	}
	_, err := queries.InsertProduct(ctx, productParams(t, "OBT-0001", "Obat Kedua"))
	if !errors.Is(err, store.ErrProductCodeTaken) {
		t.Fatalf("duplicate code error = %v, want ErrProductCodeTaken", err)
	}

	if _, err := queries.GetProductByID(ctx, newID(t)); !errors.Is(err, store.ErrProductNotFound) {
		t.Fatalf("unknown id error = %v, want ErrProductNotFound", err)
	}
	if _, err := queries.UpdateProduct(ctx, gen.UpdateProductParams{
		ID: newID(t), Code: "OBT-9999", Name: "Tidak Ada",
		ProductType: "drug", DrugClass: ptr("otc"),
	}); !errors.Is(err, store.ErrProductNotFound) {
		t.Fatalf("update unknown id error = %v, want ErrProductNotFound", err)
	}
}
