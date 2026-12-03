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

func insertCategory(t *testing.T, queries *store.Queries, name string) uuid.UUID {
	t.Helper()
	category, err := queries.InsertProductCategory(context.Background(), gen.InsertProductCategoryParams{
		ID: newID(t), CompanyID: ids.DefaultCompanyID, Name: name, IsActive: true,
	})
	if err != nil {
		t.Fatalf("insert category %q: %v", name, err)
	}
	return category.ID
}

func TestProductCategory_NameIsUniquePerCompanyCaseInsensitively(t *testing.T) {
	ctx := context.Background()
	queries := store.New(newMigratedPool(t))

	first := insertCategory(t, queries, "Obat Bebas")
	_, err := queries.InsertProductCategory(ctx, gen.InsertProductCategoryParams{
		ID: newID(t), CompanyID: ids.DefaultCompanyID, Name: "OBAT BEBAS", IsActive: true,
	})
	if !errors.Is(err, store.ErrProductCategoryNameTaken) {
		t.Fatalf("duplicate name error = %v, want ErrProductCategoryNameTaken", err)
	}

	// Renaming to a name another row owns is the same conflict; renaming to its own
	// spelling in another case is allowed.
	other := insertCategory(t, queries, "Flu & Batuk")
	_, err = queries.UpdateProductCategory(ctx, gen.UpdateProductCategoryParams{
		ID: other, CompanyID: ids.DefaultCompanyID, Name: "obat bebas", IsActive: true,
	})
	if !errors.Is(err, store.ErrProductCategoryNameTaken) {
		t.Fatalf("rename to a taken name error = %v, want ErrProductCategoryNameTaken", err)
	}
	renamed, err := queries.UpdateProductCategory(ctx, gen.UpdateProductCategoryParams{
		ID: first, CompanyID: ids.DefaultCompanyID, Name: "OBAT BEBAS", IsActive: true,
	})
	if err != nil || renamed.Name != "OBAT BEBAS" {
		t.Fatalf("rename own spelling = %+v, %v", renamed, err)
	}
}

func TestProductCategory_LookupIsScopedByCompany(t *testing.T) {
	ctx := context.Background()
	pool := newMigratedPool(t)
	queries := store.New(pool)

	id := insertCategory(t, queries, "Vitamin")
	otherCompany := newID(t)
	if _, err := pool.Exec(ctx, `INSERT INTO ms_companies (id, name) VALUES ($1, 'Apotek Uji Kedua')`, otherCompany); err != nil {
		t.Fatalf("insert second company: %v", err)
	}

	if _, err := queries.GetProductCategoryByID(ctx, id, otherCompany); !errors.Is(err, store.ErrProductCategoryNotFound) {
		t.Fatalf("get from another company = %v, want ErrProductCategoryNotFound", err)
	}
	if _, err := queries.UpdateProductCategory(ctx, gen.UpdateProductCategoryParams{
		ID: id, CompanyID: otherCompany, Name: "Dicuri", IsActive: true,
	}); !errors.Is(err, store.ErrProductCategoryNotFound) {
		t.Fatalf("update from another company = %v, want ErrProductCategoryNotFound", err)
	}
	// The same name is free in the other company.
	if _, err := queries.InsertProductCategory(ctx, gen.InsertProductCategoryParams{
		ID: newID(t), CompanyID: otherCompany, Name: "Vitamin", IsActive: true,
	}); err != nil {
		t.Fatalf("same name in another company: %v", err)
	}
	checked, err := queries.ProductCategoriesForCheck(ctx, otherCompany, []uuid.UUID{id})
	if err != nil || len(checked) != 0 {
		t.Fatalf("check from another company = %+v, %v; want none", checked, err)
	}
}

func TestProductCategory_ListSearchFilterAndKeyset(t *testing.T) {
	ctx := context.Background()
	queries := store.New(newMigratedPool(t))

	for _, name := range []string{"Antibiotik", "Analgesik", "Vitamin"} {
		insertCategory(t, queries, name)
	}
	inactive := insertCategory(t, queries, "Antasida")
	if _, err := queries.UpdateProductCategory(ctx, gen.UpdateProductCategoryParams{
		ID: inactive, CompanyID: ids.DefaultCompanyID, Name: "Antasida", IsActive: false,
	}); err != nil {
		t.Fatalf("deactivate: %v", err)
	}

	list := func(params gen.ListProductCategoriesParams) []string {
		params.CompanyID = ids.DefaultCompanyID
		if params.PageSize == 0 {
			params.PageSize = 50
		}
		rows, err := queries.ListProductCategories(ctx, params)
		if err != nil {
			t.Fatalf("list: %v", err)
		}
		names := make([]string, 0, len(rows))
		for _, row := range rows {
			names = append(names, row.Name)
		}
		return names
	}

	all := list(gen.ListProductCategoriesParams{})
	want := []string{"Analgesik", "Antasida", "Antibiotik", "Vitamin"}
	if len(all) != len(want) {
		t.Fatalf("all = %v, want %v", all, want)
	}
	for i := range want {
		if all[i] != want[i] {
			t.Fatalf("all = %v, want %v ordered by name", all, want)
		}
	}
	if got := list(gen.ListProductCategoriesParams{Search: ptr("an")}); len(got) != 3 {
		t.Fatalf("search an = %v, want 3", got)
	}
	if got := list(gen.ListProductCategoriesParams{IsActive: ptr(false)}); len(got) != 1 || got[0] != "Antasida" {
		t.Fatalf("inactive = %v, want [Antasida]", got)
	}

	// Keyset: the page after Analgesik starts at Antasida.
	first, err := queries.ListProductCategories(ctx, gen.ListProductCategoriesParams{CompanyID: ids.DefaultCompanyID, PageSize: 1})
	if err != nil || len(first) != 1 {
		t.Fatalf("first page = %+v, %v", first, err)
	}
	next := list(gen.ListProductCategoriesParams{AfterName: ptr(first[0].Name), AfterID: ptr(first[0].ID), PageSize: 1})
	if len(next) != 1 || next[0] != "Antasida" {
		t.Fatalf("second page = %v, want [Antasida]", next)
	}
}

func TestProductCategoryLinks_ReplaceAndRenameKeepsLinks(t *testing.T) {
	ctx := context.Background()
	queries := store.New(newMigratedPool(t))

	productID := insertProductWithUnits(t, queries, "OBT-0200")
	a := insertCategory(t, queries, "Antibiotik")
	b := insertCategory(t, queries, "Vitamin")
	c := insertCategory(t, queries, "Flu")

	if err := queries.ReplaceProductCategories(ctx, productID, []uuid.UUID{a, b}); err != nil {
		t.Fatalf("link a, b: %v", err)
	}
	refs, err := queries.ListProductCategoryRefs(ctx, productID)
	if err != nil || len(refs) != 2 || refs[0].Name != "Antibiotik" || refs[1].Name != "Vitamin" {
		t.Fatalf("refs = %+v, %v; want Antibiotik, Vitamin", refs, err)
	}

	// Replacing the set drops the old links and adds the new one.
	if err := queries.ReplaceProductCategories(ctx, productID, []uuid.UUID{c}); err != nil {
		t.Fatalf("replace with c: %v", err)
	}
	refs, _ = queries.ListProductCategoryRefs(ctx, productID)
	if len(refs) != 1 || refs[0].ID != c {
		t.Fatalf("refs after replace = %+v, want only c", refs)
	}

	// A rename keeps the link and the new name shows at once.
	if _, err := queries.UpdateProductCategory(ctx, gen.UpdateProductCategoryParams{
		ID: c, CompanyID: ids.DefaultCompanyID, Name: "Flu dan Batuk", IsActive: true,
	}); err != nil {
		t.Fatalf("rename: %v", err)
	}
	refs, _ = queries.ListProductCategoryRefs(ctx, productID)
	if len(refs) != 1 || refs[0].Name != "Flu dan Batuk" {
		t.Fatalf("refs after rename = %+v, want the new name", refs)
	}

	// An empty set clears every link.
	if err := queries.ReplaceProductCategories(ctx, productID, nil); err != nil {
		t.Fatalf("clear: %v", err)
	}
	if refs, _ = queries.ListProductCategoryRefs(ctx, productID); len(refs) != 0 {
		t.Fatalf("refs after clear = %+v, want none", refs)
	}
}

func TestListProducts_FiltersByCategory(t *testing.T) {
	ctx := context.Background()
	queries := store.New(newMigratedPool(t))

	withCategory := insertProductWithUnits(t, queries, "OBT-0300")
	insertProductWithUnits(t, queries, "OBT-0301")
	category := insertCategory(t, queries, "Antibiotik")
	if err := queries.ReplaceProductCategories(ctx, withCategory, []uuid.UUID{category}); err != nil {
		t.Fatalf("link: %v", err)
	}

	rows, err := queries.ListProducts(ctx, gen.ListProductsParams{CategoryID: &category, PageSize: 10})
	if err != nil {
		t.Fatalf("list by category: %v", err)
	}
	if len(rows) != 1 || rows[0].ID != withCategory {
		t.Fatalf("products with the category = %+v, want only %s", rows, withCategory)
	}
	all, err := queries.ListProducts(ctx, gen.ListProductsParams{PageSize: 10})
	if err != nil || len(all) != 2 {
		t.Fatalf("unfiltered = %d products, %v; want 2", len(all), err)
	}
}

func TestUnit_SeededListNameRuleAndLookup(t *testing.T) {
	ctx := context.Background()
	queries := store.New(newMigratedPool(t))

	// The starter list is seeded for the default company, without duplicates.
	units, err := queries.ListUnits(ctx, gen.ListUnitsParams{CompanyID: ids.DefaultCompanyID, PageSize: 100})
	if err != nil {
		t.Fatalf("list units: %v", err)
	}
	if len(units) != 20 {
		t.Fatalf("seeded units = %d, want 20", len(units))
	}

	// A seeded name is taken, whatever its case.
	_, err = queries.InsertUnit(ctx, gen.InsertUnitParams{
		ID: newID(t), CompanyID: ids.DefaultCompanyID, Name: "tablet", IsActive: true,
	})
	if !errors.Is(err, store.ErrMasterUnitNameTaken) {
		t.Fatalf("duplicate unit = %v, want ErrMasterUnitNameTaken", err)
	}

	// GetUnitIDByLowerName is case-insensitive and reports a missing name.
	upper, err := queries.GetUnitIDByLowerName(ctx, ids.DefaultCompanyID, "TABLET")
	if err != nil {
		t.Fatalf("lookup TABLET: %v", err)
	}
	lower, _ := queries.GetUnitIDByLowerName(ctx, ids.DefaultCompanyID, "tablet")
	if upper != lower {
		t.Fatalf("lookup differs by case: %s vs %s", upper, lower)
	}
	if _, err := queries.GetUnitIDByLowerName(ctx, ids.DefaultCompanyID, "Tidak Ada"); !errors.Is(err, store.ErrMasterUnitNotFound) {
		t.Fatalf("missing unit lookup = %v, want ErrMasterUnitNotFound", err)
	}
}
