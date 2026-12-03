//go:build integration

package store_test

import (
	"context"
	"errors"
	"testing"

	"github.com/google/uuid"

	"github.com/erwana32/apotekerza/internal/masterdata/store"
	"github.com/erwana32/apotekerza/internal/masterdata/store/gen"
	"github.com/erwana32/apotekerza/internal/platform/ids"
)

// seededUnitID returns the id of a starter unit of the default company. The
// migration seeds the starter list, so a test refers to a unit by its name.
func seededUnitID(t *testing.T, queries *store.Queries, name string) uuid.UUID {
	t.Helper()
	id, err := queries.GetUnitIDByLowerName(context.Background(), ids.DefaultCompanyID, name)
	if err != nil {
		t.Fatalf("seeded unit %q: %v", name, err)
	}
	return id
}

// insertProductWithUnits creates a product and returns its id.
func insertProductWithUnits(t *testing.T, queries *store.Queries, code string) uuid.UUID {
	t.Helper()
	product, err := queries.InsertProduct(context.Background(), productParams(t, code, "Obat Uji"))
	if err != nil {
		t.Fatalf("insert product %s: %v", code, err)
	}
	return product.ID
}

// unitParams returns a valid unit insert.
func unitParams(t *testing.T, queries *store.Queries, productID uuid.UUID, name string, factor int, price string) gen.InsertProductUnitParams {
	t.Helper()
	return gen.InsertProductUnitParams{
		ID: newID(t), ProductID: productID, UnitID: seededUnitID(t, queries, name),
		ConversionFactor: int32(factor), SellingPriceAmount: mustDecimal(t, price),
	}
}

func TestProductUnit_InsertListUpdateDelete(t *testing.T) {
	ctx := context.Background()
	queries := store.New(newMigratedPool(t))

	productID := insertProductWithUnits(t, queries, "OBT-0100")
	otherID := insertProductWithUnits(t, queries, "OBT-0101")

	tablet, err := queries.InsertProductUnit(ctx, unitParams(t, queries, productID, "Tablet", 1, "500.00"))
	if err != nil {
		t.Fatalf("insert tablet: %v", err)
	}
	strip, err := queries.InsertProductUnit(ctx, unitParams(t, queries, productID, "Strip", 10, "4500.00"))
	if err != nil {
		t.Fatalf("insert strip: %v", err)
	}
	box, err := queries.InsertProductUnit(ctx, unitParams(t, queries, productID, "Box", 100, "40000.00"))
	if err != nil {
		t.Fatalf("insert box: %v", err)
	}
	if _, err := queries.InsertProductUnit(ctx, unitParams(t, queries, otherID, "Tablet", 1, "700.00")); err != nil {
		t.Fatalf("insert other product's tablet: %v", err)
	}

	units, err := queries.ListProductUnitsByProductID(ctx, productID)
	if err != nil {
		t.Fatalf("list units: %v", err)
	}
	if len(units) != 3 || units[0].Name != "Tablet" || units[1].Name != "Strip" || units[2].Name != "Box" {
		t.Fatalf("units = %+v, want tablet, strip, box in factor order", units)
	}
	if units[1].SellingPrice.StringFixed(2) != "4500.00" || units[1].ConversionFactor != 10 {
		t.Fatalf("strip = %+v", units[1])
	}

	// One query for a page of products returns both sets.
	all, err := queries.ListProductUnitsByProductIDs(ctx, []uuid.UUID{productID, otherID})
	if err != nil {
		t.Fatalf("list units of several products: %v", err)
	}
	if len(all) != 4 {
		t.Fatalf("units of two products = %d, want 4", len(all))
	}

	// A price change keeps the row and its id.
	updated, err := queries.UpdateProductUnit(ctx, gen.UpdateProductUnitParams{
		ID: strip.ID, UnitID: strip.UnitID, ConversionFactor: 10,
		SellingPriceAmount: mustDecimal(t, "4750.00"),
	})
	if err != nil {
		t.Fatalf("update strip: %v", err)
	}
	if updated.ID != strip.ID || updated.SellingPrice.StringFixed(2) != "4750.00" {
		t.Fatalf("updated strip = %+v", updated)
	}

	// Removing a tier leaves the other units alone.
	if err := queries.DeleteProductUnit(ctx, box.ID); err != nil {
		t.Fatalf("delete box: %v", err)
	}
	remaining, err := queries.ListProductUnitsByProductID(ctx, productID)
	if err != nil {
		t.Fatalf("list after delete: %v", err)
	}
	if len(remaining) != 2 {
		t.Fatalf("remaining units = %d, want 2", len(remaining))
	}
	if remaining[0].ID != tablet.ID {
		t.Fatalf("smallest unit changed id: %s", remaining[0].ID)
	}
}

func TestProductUnit_UniqueNameAndSmallestUnit(t *testing.T) {
	ctx := context.Background()
	queries := store.New(newMigratedPool(t))

	productID := insertProductWithUnits(t, queries, "OBT-0102")
	if _, err := queries.InsertProductUnit(ctx, unitParams(t, queries, productID, "Tablet", 1, "500.00")); err != nil {
		t.Fatalf("insert tablet: %v", err)
	}

	// A unit of the master is used once per product, whatever its spelling.
	_, err := queries.InsertProductUnit(ctx, unitParams(t, queries, productID, "tablet", 10, "4500.00"))
	if !errors.Is(err, store.ErrUnitNameDuplicate) {
		t.Fatalf("duplicate name error = %v, want ErrUnitNameDuplicate", err)
	}

	// A product has exactly one smallest unit.
	_, err = queries.InsertProductUnit(ctx, unitParams(t, queries, productID, "Kapsul", 1, "500.00"))
	if !errors.Is(err, store.ErrDuplicateSmallestUnit) {
		t.Fatalf("second smallest unit error = %v, want ErrDuplicateSmallestUnit", err)
	}

	if _, err := queries.UpdateProductUnit(ctx, gen.UpdateProductUnitParams{
		ID: newID(t), UnitID: seededUnitID(t, queries, "Strip"), ConversionFactor: 10,
		SellingPriceAmount: mustDecimal(t, "4500.00"),
	}); !errors.Is(err, store.ErrUnitNotFound) {
		t.Fatalf("update unknown unit error = %v, want ErrUnitNotFound", err)
	}
}
