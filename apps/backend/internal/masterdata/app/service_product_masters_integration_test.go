//go:build integration

package app_test

import (
	"context"
	"testing"

	"github.com/google/uuid"

	"github.com/erwana32/apotekerza/internal/masterdata/app"
	"github.com/erwana32/apotekerza/internal/masterdata/domain"
)

// withCategories returns a valid product input that carries the given categories.
func withCategories(t *testing.T, code string, categories ...domain.ProductCategory) app.ProductInput {
	t.Helper()
	in := productInput(t, code)
	for _, category := range categories {
		in.CategoryIDs = append(in.CategoryIDs, category.ID)
	}
	return in
}

func categoryNamesOf(product domain.Product) []string {
	names := make([]string, 0, len(product.Categories))
	for _, category := range product.Categories {
		names = append(names, category.Name)
	}
	return names
}

func requireNames(t *testing.T, got []string, want ...string) {
	t.Helper()
	if len(got) != len(want) {
		t.Fatalf("names = %v, want %v", got, want)
	}
	for i := range want {
		if got[i] != want[i] {
			t.Fatalf("names = %v, want %v", got, want)
		}
	}
}

func productCount(t *testing.T, service *app.Service) int {
	t.Helper()
	page, err := service.ListProducts(context.Background(), app.ListProductsInput{Limit: 100})
	if err != nil {
		t.Fatalf("list products: %v", err)
	}
	return len(page.Items)
}

func TestCreateProduct_StoresCategoriesAndUnitNamesFromTheMasters(t *testing.T) {
	ctx := context.Background()
	service, pool, actor := newService(t)
	flu := mustCategory(t, service, actor, "Flu & Batuk")
	free := mustCategory(t, service, actor, "Obat Bebas")

	created, err := service.CreateProduct(ctx, actor, withCategories(t, "OBT-0001", free, flu))
	if err != nil {
		t.Fatalf("create: %v", err)
	}
	// Categories come back ordered by name, whatever order the request used.
	requireNames(t, categoryNamesOf(created), "Flu & Batuk", "Obat Bebas")
	if created.Units[0].Name != "Tablet" || created.Units[1].Name != "Strip" {
		t.Fatalf("unit names = %q, %q; want the master names", created.Units[0].Name, created.Units[1].Name)
	}

	stored, err := service.GetProduct(ctx, created.ID)
	if err != nil {
		t.Fatalf("get: %v", err)
	}
	requireNames(t, categoryNamesOf(stored), "Flu & Batuk", "Obat Bebas")
	if stored.Units[0].UnitID != seededUnit(t, "Tablet") || stored.Units[0].Name != "Tablet" {
		t.Fatalf("stored smallest unit = %+v", stored.Units[0])
	}

	// The history shows the categories by name.
	events := auditEvents(t, pool, domain.EntityProduct, created.ID)
	entry, ok := events[0].Changes["categories"].(map[string]any)
	if !ok {
		t.Fatalf("create changes = %v, want categories", events[0].Changes)
	}
	to, _ := entry["to"].([]any)
	if len(to) != 2 || to[0] != "Flu & Batuk" || to[1] != "Obat Bebas" {
		t.Fatalf("categories to = %v", entry["to"])
	}
}

func TestCreateProduct_CategoryRules(t *testing.T) {
	ctx := context.Background()
	service, pool, actor := newService(t)
	other := otherCompanyActor(t, pool)

	a := mustCategory(t, service, actor, "A")
	b := mustCategory(t, service, actor, "B")
	c := mustCategory(t, service, actor, "C")
	d := mustCategory(t, service, actor, "D")
	inactive := mustCategory(t, service, actor, "Lama")
	deactivateCategory(t, service, actor, inactive)
	foreign := mustCategory(t, service, other, "Milik Lain")

	tests := []struct {
		name     string
		in       app.ProductInput
		wantCode string
	}{
		{"exactly three is allowed", withCategories(t, "OBT-0001", a, b, c), ""},
		{"a fourth is over the limit", withCategories(t, "OBT-0002", a, b, c, d), "PRODUCT_CATEGORY_LIMIT_EXCEEDED"},
		{"the same category twice", withCategories(t, "OBT-0003", a, a), "VALIDATION_FAILED"},
		{"an unknown id", func() app.ProductInput {
			in := productInput(t, "OBT-0004")
			in.CategoryIDs = []uuid.UUID{newID(t)}
			return in
		}(), "PRODUCT_CATEGORY_NOT_FOUND"},
		{"a category of another company", withCategories(t, "OBT-0005", foreign), "PRODUCT_CATEGORY_NOT_FOUND"},
		{"an inactive category is not newly assigned", withCategories(t, "OBT-0006", inactive), "PRODUCT_CATEGORY_INACTIVE"},
	}
	created := 0
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			_, err := service.CreateProduct(ctx, actor, tt.in)
			if tt.wantCode == "" {
				if err != nil {
					t.Fatalf("create: %v", err)
				}
				created++
				return
			}
			wantCode(t, err, tt.wantCode)
		})
	}
	// A rejected request stored nothing: no product, so no half-saved links.
	if got := productCount(t, service); got != created {
		t.Fatalf("products = %d, want %d (rejected requests must leave nothing behind)", got, created)
	}
}

func TestCreateProduct_UnitRules(t *testing.T) {
	ctx := context.Background()
	service, pool, actor := newService(t)
	other := otherCompanyActor(t, pool)

	inactiveUnit, err := service.CreateUnit(ctx, actor, app.MasterInput{Name: "Karton"})
	if err != nil {
		t.Fatalf("create unit: %v", err)
	}
	if _, err := service.UpdateUnit(ctx, actor, inactiveUnit.ID, app.MasterInput{Name: "Karton", IsActive: false}); err != nil {
		t.Fatalf("deactivate unit: %v", err)
	}
	foreignUnit, err := service.CreateUnit(ctx, other, app.MasterInput{Name: "Unit Lain"})
	if err != nil {
		t.Fatalf("create foreign unit: %v", err)
	}

	tests := []struct {
		name     string
		unitID   uuid.UUID
		wantCode string
	}{
		{"an unknown unit", newID(t), "UNIT_NOT_FOUND"},
		{"a unit of another company", foreignUnit.ID, "UNIT_NOT_FOUND"},
		{"an inactive unit is not newly assigned", inactiveUnit.ID, "UNIT_INACTIVE"},
	}
	for i, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			in := productInput(t, "OBT-010"+string(rune('0'+i)))
			in.Units[1].UnitID = tt.unitID
			_, err := service.CreateProduct(ctx, actor, in)
			wantCode(t, err, tt.wantCode)
		})
	}
	if got := productCount(t, service); got != 0 {
		t.Fatalf("products = %d, want 0 after rejected requests", got)
	}

	// The same unit twice is UNIT_NAME_DUPLICATE, also when it is the smallest.
	in := productInput(t, "OBT-0200")
	in.Units[1].UnitID = in.Units[0].UnitID
	_, err = service.CreateProduct(ctx, actor, in)
	wantCode(t, err, "UNIT_NAME_DUPLICATE")
}

func TestUpdateProduct_ReplacesTheCategorySet(t *testing.T) {
	ctx := context.Background()
	service, pool, actor := newService(t)
	a := mustCategory(t, service, actor, "Antibiotik")
	b := mustCategory(t, service, actor, "Vitamin")
	c := mustCategory(t, service, actor, "Flu")

	created, err := service.CreateProduct(ctx, actor, withCategories(t, "OBT-0001", a, b))
	if err != nil {
		t.Fatalf("create: %v", err)
	}

	in := withCategories(t, "OBT-0001", b, c)
	in.Units = unitInputsOf(created)
	updated, err := service.UpdateProduct(ctx, actor, created.ID, in)
	if err != nil {
		t.Fatalf("update: %v", err)
	}
	requireNames(t, categoryNamesOf(updated), "Flu", "Vitamin")
	stored, _ := service.GetProduct(ctx, created.ID)
	requireNames(t, categoryNamesOf(stored), "Flu", "Vitamin")

	events := auditEvents(t, pool, domain.EntityProduct, created.ID)
	entry, ok := events[len(events)-1].Changes["categories"].(map[string]any)
	if !ok {
		t.Fatalf("update changes = %v, want categories", events[len(events)-1].Changes)
	}
	from, _ := entry["from"].([]any)
	to, _ := entry["to"].([]any)
	if len(from) != 2 || from[0] != "Antibiotik" || len(to) != 2 || to[0] != "Flu" {
		t.Fatalf("categories change = %v -> %v", from, to)
	}

	// No categories at all clears the set.
	clear := productInput(t, "OBT-0001")
	clear.Units = unitInputsOf(created)
	cleared, err := service.UpdateProduct(ctx, actor, created.ID, clear)
	if err != nil || len(cleared.Categories) != 0 {
		t.Fatalf("clear = %+v, %v", cleared.Categories, err)
	}
}

func TestUpdateProduct_RejectedCategoryChangeLeavesTheStoredSet(t *testing.T) {
	ctx := context.Background()
	service, _, actor := newService(t)
	a := mustCategory(t, service, actor, "Antibiotik")
	b := mustCategory(t, service, actor, "Vitamin")
	created, err := service.CreateProduct(ctx, actor, withCategories(t, "OBT-0001", a))
	if err != nil {
		t.Fatalf("create: %v", err)
	}

	// Valid categories, but one unit does not exist: nothing may change, not even
	// the category set that would otherwise have been replaced first.
	in := withCategories(t, "OBT-0001", b)
	in.Units = unitInputsOf(created)
	in.Units[1].UnitID = newID(t)
	_, err = service.UpdateProduct(ctx, actor, created.ID, in)
	wantCode(t, err, "UNIT_NOT_FOUND")

	stored, _ := service.GetProduct(ctx, created.ID)
	requireNames(t, categoryNamesOf(stored), "Antibiotik")

	tooMany := withCategories(t, "OBT-0001", a, b, mustCategory(t, service, actor, "C"), mustCategory(t, service, actor, "D"))
	tooMany.Units = unitInputsOf(created)
	_, err = service.UpdateProduct(ctx, actor, created.ID, tooMany)
	wantCode(t, err, "PRODUCT_CATEGORY_LIMIT_EXCEEDED")
	stored, _ = service.GetProduct(ctx, created.ID)
	requireNames(t, categoryNamesOf(stored), "Antibiotik")
}

func TestUpdateProduct_AnInactiveCategoryStaysButCannotBeNewlyAssigned(t *testing.T) {
	ctx := context.Background()
	service, _, actor := newService(t)
	held := mustCategory(t, service, actor, "Lama")
	fresh := mustCategory(t, service, actor, "Baru")
	other := mustCategory(t, service, actor, "Lain")

	created, err := service.CreateProduct(ctx, actor, withCategories(t, "OBT-0001", held))
	if err != nil {
		t.Fatalf("create: %v", err)
	}
	deactivateCategory(t, service, actor, held)
	deactivateCategory(t, service, actor, other)

	// The product still shows the inactive category, and saving it unchanged works.
	stored, _ := service.GetProduct(ctx, created.ID)
	requireNames(t, categoryNamesOf(stored), "Lama")
	keep := withCategories(t, "OBT-0001", held, fresh)
	keep.Units = unitInputsOf(created)
	updated, err := service.UpdateProduct(ctx, actor, created.ID, keep)
	if err != nil {
		t.Fatalf("keeping an inactive category the product already has: %v", err)
	}
	requireNames(t, categoryNamesOf(updated), "Baru", "Lama")

	// Another inactive category cannot be added.
	add := withCategories(t, "OBT-0001", held, other)
	add.Units = unitInputsOf(created)
	_, err = service.UpdateProduct(ctx, actor, created.ID, add)
	wantCode(t, err, "PRODUCT_CATEGORY_INACTIVE")

	// Once removed, the inactive category is no longer held, so it cannot return.
	drop := withCategories(t, "OBT-0001", fresh)
	drop.Units = unitInputsOf(created)
	if _, err := service.UpdateProduct(ctx, actor, created.ID, drop); err != nil {
		t.Fatalf("remove the inactive category: %v", err)
	}
	back := withCategories(t, "OBT-0001", held)
	back.Units = unitInputsOf(created)
	_, err = service.UpdateProduct(ctx, actor, created.ID, back)
	wantCode(t, err, "PRODUCT_CATEGORY_INACTIVE")
}

func TestUpdateProduct_AnInactiveUnitStaysButCannotBeNewlyAssigned(t *testing.T) {
	ctx := context.Background()
	service, _, actor := newService(t)
	created, err := service.CreateProduct(ctx, actor, productInput(t, "OBT-0001"))
	if err != nil {
		t.Fatalf("create: %v", err)
	}

	strip := seededUnit(t, "Strip")
	if _, err := service.UpdateUnit(ctx, actor, strip, app.MasterInput{Name: "Strip", IsActive: false}); err != nil {
		t.Fatalf("deactivate Strip: %v", err)
	}
	box := seededUnit(t, "Box")
	if _, err := service.UpdateUnit(ctx, actor, box, app.MasterInput{Name: "Box", IsActive: false}); err != nil {
		t.Fatalf("deactivate Box: %v", err)
	}

	// The product keeps Strip and still shows its name; saving it works.
	stored, _ := service.GetProduct(ctx, created.ID)
	if stored.Units[1].Name != "Strip" {
		t.Fatalf("unit shown = %q, want Strip", stored.Units[1].Name)
	}
	keep := productInput(t, "OBT-0001")
	keep.Units = unitInputsOf(created)
	keep.Units[1].SellingPrice = testMoney(t, "4600.00")
	if _, err := service.UpdateProduct(ctx, actor, created.ID, keep); err != nil {
		t.Fatalf("a price change on a product that holds an inactive unit: %v", err)
	}

	// A different inactive unit cannot be chosen for the row.
	swap := productInput(t, "OBT-0001")
	swap.Units = unitInputsOf(created)
	swap.Units[1].UnitID = box
	_, err = service.UpdateProduct(ctx, actor, created.ID, swap)
	wantCode(t, err, "UNIT_INACTIVE")
}

func TestUpdateProduct_RenamingAMasterKeepsLinksAndHistoryShowsTheNewName(t *testing.T) {
	ctx := context.Background()
	service, pool, actor := newService(t)
	category := mustCategory(t, service, actor, "Obat Bebas")
	extra := mustCategory(t, service, actor, "Flu")
	created, err := service.CreateProduct(ctx, actor, withCategories(t, "OBT-0001", category))
	if err != nil {
		t.Fatalf("create: %v", err)
	}

	if _, err := service.UpdateProductCategory(ctx, actor, category.ID, app.MasterInput{Name: "Obat Bebas Plus", IsActive: true}); err != nil {
		t.Fatalf("rename category: %v", err)
	}
	if _, err := service.UpdateUnit(ctx, actor, seededUnit(t, "Strip"), app.MasterInput{Name: "Strip Besar", IsActive: true}); err != nil {
		t.Fatalf("rename unit: %v", err)
	}

	// The link survives and every read shows the new names.
	stored, _ := service.GetProduct(ctx, created.ID)
	requireNames(t, categoryNamesOf(stored), "Obat Bebas Plus")
	if stored.Units[1].Name != "Strip Besar" {
		t.Fatalf("unit name after rename = %q, want Strip Besar", stored.Units[1].Name)
	}
	if conversion, err := service.GetUnitConversion(ctx, created.ID, "strip besar"); err != nil || conversion != 10 {
		t.Fatalf("GetUnitConversion by the new name = %d, %v; want 10", conversion, err)
	}

	// A later change of the product records the new name, with no phantom change
	// for the unit that was only renamed in the master.
	in := withCategories(t, "OBT-0001", category, extra)
	in.Units = unitInputsOf(created)
	if _, err := service.UpdateProduct(ctx, actor, created.ID, in); err != nil {
		t.Fatalf("update: %v", err)
	}
	events := auditEvents(t, pool, domain.EntityProduct, created.ID)
	last := events[len(events)-1].Changes
	entry, ok := last["categories"].(map[string]any)
	if !ok {
		t.Fatalf("update changes = %v, want categories", last)
	}
	from, _ := entry["from"].([]any)
	if len(from) != 1 || from[0] != "Obat Bebas Plus" {
		t.Fatalf("categories from = %v, want the renamed name", entry["from"])
	}
	for field := range last {
		if field == "unitsAdded" || field == "unitsRemoved" || len(field) > 9 && field[:9] == "unitName." {
			t.Fatalf("a renamed master produced a product change: %s in %v", field, last)
		}
	}
}

func TestListProducts_FiltersByCategoryAndReturnsCategories(t *testing.T) {
	ctx := context.Background()
	service, _, actor := newService(t)
	flu := mustCategory(t, service, actor, "Flu")
	free := mustCategory(t, service, actor, "Obat Bebas")

	withFlu, err := service.CreateProduct(ctx, actor, withCategories(t, "OBT-0001", flu, free))
	if err != nil {
		t.Fatalf("create: %v", err)
	}
	if _, err := service.CreateProduct(ctx, actor, withCategories(t, "OBT-0002", free)); err != nil {
		t.Fatalf("create: %v", err)
	}
	if _, err := service.CreateProduct(ctx, actor, productInput(t, "OBT-0003")); err != nil {
		t.Fatalf("create: %v", err)
	}

	page, err := service.ListProducts(ctx, app.ListProductsInput{Limit: 10, CategoryID: &flu.ID})
	if err != nil || len(page.Items) != 1 || page.Items[0].ID != withFlu.ID {
		t.Fatalf("flu filter = %+v, %v; want only %s", page.Items, err, withFlu.ID)
	}
	requireNames(t, categoryNamesOf(page.Items[0]), "Flu", "Obat Bebas")

	page, err = service.ListProducts(ctx, app.ListProductsInput{Limit: 10, CategoryID: &free.ID})
	if err != nil || len(page.Items) != 2 {
		t.Fatalf("free filter = %d products, %v; want 2", len(page.Items), err)
	}
	all, _ := service.ListProducts(ctx, app.ListProductsInput{Limit: 10})
	if len(all.Items) != 3 || len(all.Items[2].Categories) != 0 {
		t.Fatalf("unfiltered = %d products; the product without a category must have none", len(all.Items))
	}
}

// unitInputsOf turns the stored units of a product into the input an update sends,
// keeping each row's id, so the update edits the rows and does not replace them.
func unitInputsOf(product domain.Product) []app.ProductUnitInput {
	inputs := make([]app.ProductUnitInput, 0, len(product.Units))
	for _, unit := range product.Units {
		inputs = append(inputs, app.ProductUnitInput{
			ID: unit.ID, UnitID: unit.UnitID, ConversionFactor: unit.ConversionFactor, SellingPrice: unit.SellingPrice,
		})
	}
	return inputs
}

// withRack returns a valid product input that carries the given rack.
func withRack(t *testing.T, code string, rackID uuid.UUID) app.ProductInput {
	t.Helper()
	in := productInput(t, code)
	in.RackID = &rackID
	return in
}

func TestCreateProduct_StoresTheRackFromTheMaster(t *testing.T) {
	ctx := context.Background()
	service, pool, actor := newService(t)
	rack := mustRack(t, service, actor, "Rak A1")

	created, err := service.CreateProduct(ctx, actor, withRack(t, "OBT-0001", rack.ID))
	if err != nil {
		t.Fatalf("create: %v", err)
	}
	if created.Rack == nil || created.Rack.ID != rack.ID || created.Rack.Name != "Rak A1" {
		t.Fatalf("rack = %+v, want the id and the name of the master", created.Rack)
	}

	stored, err := service.GetProduct(ctx, created.ID)
	if err != nil {
		t.Fatalf("get: %v", err)
	}
	if stored.Rack == nil || stored.Rack.Name != "Rak A1" {
		t.Fatalf("stored rack = %+v, want Rak A1", stored.Rack)
	}

	// The history shows the rack by name.
	events := auditEvents(t, pool, domain.EntityProduct, created.ID)
	entry, ok := events[0].Changes["rackName"].(map[string]any)
	if !ok {
		t.Fatalf("create changes = %v, want rackName", events[0].Changes)
	}
	if entry["to"] != "Rak A1" {
		t.Fatalf("rackName to = %v, want Rak A1", entry["to"])
	}
}

func TestCreateProduct_RackRules(t *testing.T) {
	ctx := context.Background()
	service, pool, actor := newService(t)
	other := otherCompanyActor(t, pool)

	inactive := mustRack(t, service, actor, "Rak Lama")
	if _, err := service.UpdateRack(ctx, actor, inactive.ID, app.MasterInput{
		Name: inactive.Name, IsActive: false,
	}); err != nil {
		t.Fatalf("deactivate rack: %v", err)
	}
	foreign := mustRack(t, service, other, "Rak Milik Lain")

	tests := []struct {
		name     string
		rackID   uuid.UUID
		wantCode string
	}{
		{"an unknown rack", newID(t), "RACK_NOT_FOUND"},
		{"a rack of another company", foreign.ID, "RACK_NOT_FOUND"},
		{"an inactive rack is not newly assigned", inactive.ID, "RACK_INACTIVE"},
	}
	for i, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			in := productInput(t, "OBT-010"+string(rune('0'+i)))
			in.RackID = &tt.rackID
			_, err := service.CreateProduct(ctx, actor, in)
			wantCode(t, err, tt.wantCode)
		})
	}
	// A rejected request stored nothing: no product, so no half-saved links.
	if got := productCount(t, service); got != 0 {
		t.Fatalf("products = %d, want 0 after rejected requests", got)
	}
}

func TestUpdateProduct_ReplacesAndClearsTheRack(t *testing.T) {
	ctx := context.Background()
	service, pool, actor := newService(t)
	first := mustRack(t, service, actor, "Rak A1")
	second := mustRack(t, service, actor, "Rak B2")

	created, err := service.CreateProduct(ctx, actor, withRack(t, "OBT-0001", first.ID))
	if err != nil {
		t.Fatalf("create: %v", err)
	}

	in := withRack(t, "OBT-0001", second.ID)
	in.Units = unitInputsOf(created)
	updated, err := service.UpdateProduct(ctx, actor, created.ID, in)
	if err != nil {
		t.Fatalf("update: %v", err)
	}
	if updated.Rack == nil || updated.Rack.ID != second.ID {
		t.Fatalf("rack = %+v, want the new rack", updated.Rack)
	}
	stored, _ := service.GetProduct(ctx, created.ID)
	if stored.Rack == nil || stored.Rack.Name != "Rak B2" {
		t.Fatalf("stored rack = %+v, want Rak B2", stored.Rack)
	}

	events := auditEvents(t, pool, domain.EntityProduct, created.ID)
	entry, ok := events[len(events)-1].Changes["rackName"].(map[string]any)
	if !ok {
		t.Fatalf("update changes = %v, want rackName", events[len(events)-1].Changes)
	}
	if entry["from"] != "Rak A1" || entry["to"] != "Rak B2" {
		t.Fatalf("rackName change = %v, want Rak A1 -> Rak B2", entry)
	}

	// No rack at all clears it.
	clear := productInput(t, "OBT-0001")
	clear.Units = unitInputsOf(created)
	cleared, err := service.UpdateProduct(ctx, actor, created.ID, clear)
	if err != nil || cleared.Rack != nil {
		t.Fatalf("clear = %+v, %v", cleared.Rack, err)
	}
	stored, _ = service.GetProduct(ctx, created.ID)
	if stored.Rack != nil {
		t.Fatalf("stored rack = %+v, want none", stored.Rack)
	}
}

func TestUpdateProduct_AnInactiveRackStaysButCannotBeNewlyAssigned(t *testing.T) {
	ctx := context.Background()
	service, _, actor := newService(t)
	held := mustRack(t, service, actor, "Rak Lama")
	fresh := mustRack(t, service, actor, "Rak Baru")
	other := mustRack(t, service, actor, "Rak Lain")

	created, err := service.CreateProduct(ctx, actor, withRack(t, "OBT-0001", held.ID))
	if err != nil {
		t.Fatalf("create: %v", err)
	}
	if _, err := service.UpdateRack(ctx, actor, held.ID, app.MasterInput{
		Name: held.Name, IsActive: false,
	}); err != nil {
		t.Fatalf("deactivate rack: %v", err)
	}
	if _, err := service.UpdateRack(ctx, actor, other.ID, app.MasterInput{
		Name: other.Name, IsActive: false,
	}); err != nil {
		t.Fatalf("deactivate other rack: %v", err)
	}

	// The product still shows the inactive rack, and saving it unchanged works.
	stored, _ := service.GetProduct(ctx, created.ID)
	if stored.Rack == nil || stored.Rack.Name != "Rak Lama" {
		t.Fatalf("stored rack = %+v, want Rak Lama", stored.Rack)
	}
	keep := withRack(t, "OBT-0001", held.ID)
	keep.Units = unitInputsOf(created)
	if _, err := service.UpdateProduct(ctx, actor, created.ID, keep); err != nil {
		t.Fatalf("keeping an inactive rack the product already has: %v", err)
	}

	// Another inactive rack cannot be added.
	add := withRack(t, "OBT-0001", other.ID)
	add.Units = unitInputsOf(created)
	_, err = service.UpdateProduct(ctx, actor, created.ID, add)
	wantCode(t, err, "RACK_INACTIVE")

	// Once removed, the inactive rack is no longer held, so it cannot return.
	drop := withRack(t, "OBT-0001", fresh.ID)
	drop.Units = unitInputsOf(created)
	if _, err := service.UpdateProduct(ctx, actor, created.ID, drop); err != nil {
		t.Fatalf("remove the inactive rack: %v", err)
	}
	back := withRack(t, "OBT-0001", held.ID)
	back.Units = unitInputsOf(created)
	_, err = service.UpdateProduct(ctx, actor, created.ID, back)
	wantCode(t, err, "RACK_INACTIVE")
}

func TestUpdateProduct_RenamingARackKeepsTheLinkAndShowsTheNewName(t *testing.T) {
	ctx := context.Background()
	service, pool, actor := newService(t)
	rack := mustRack(t, service, actor, "Rak A1")

	created, err := service.CreateProduct(ctx, actor, withRack(t, "OBT-0001", rack.ID))
	if err != nil {
		t.Fatalf("create: %v", err)
	}
	if _, err := service.UpdateRack(ctx, actor, rack.ID, app.MasterInput{
		Name: "Rak A2", IsActive: true,
	}); err != nil {
		t.Fatalf("rename rack: %v", err)
	}

	// The link survives and every read shows the new name.
	stored, _ := service.GetProduct(ctx, created.ID)
	if stored.Rack == nil || stored.Rack.Name != "Rak A2" {
		t.Fatalf("rack after rename = %+v, want Rak A2", stored.Rack)
	}

	// A later change of the product records the product's own change, not the
	// rename of the master: the rack keeps the same id and name in the product.
	in := withRack(t, "OBT-0001", rack.ID)
	in.Units = unitInputsOf(created)
	in.Name = "Paracetamol 500 mg Plus"
	if _, err := service.UpdateProduct(ctx, actor, created.ID, in); err != nil {
		t.Fatalf("update: %v", err)
	}
	events := auditEvents(t, pool, domain.EntityProduct, created.ID)
	last := events[len(events)-1].Changes
	if _, ok := last["rackName"]; ok {
		t.Fatalf("update changes = %v, want no rack change", last)
	}
	if _, ok := last["name"]; !ok {
		t.Fatalf("update changes = %v, want the name", last)
	}
}

func TestListProducts_FiltersByRack(t *testing.T) {
	ctx := context.Background()
	service, _, actor := newService(t)
	first := mustRack(t, service, actor, "Rak A1")
	second := mustRack(t, service, actor, "Rak B2")

	withFirst, err := service.CreateProduct(ctx, actor, withRack(t, "OBT-0001", first.ID))
	if err != nil {
		t.Fatalf("create: %v", err)
	}
	if _, err := service.CreateProduct(ctx, actor, withRack(t, "OBT-0002", second.ID)); err != nil {
		t.Fatalf("create: %v", err)
	}
	if _, err := service.CreateProduct(ctx, actor, productInput(t, "OBT-0003")); err != nil {
		t.Fatalf("create: %v", err)
	}

	page, err := service.ListProducts(ctx, app.ListProductsInput{Limit: 10, RackID: &first.ID})
	if err != nil || len(page.Items) != 1 || page.Items[0].ID != withFirst.ID {
		t.Fatalf("rack filter = %+v, %v; want only %s", page.Items, err, withFirst.ID)
	}
	if page.Items[0].Rack == nil || page.Items[0].Rack.Name != "Rak A1" {
		t.Fatalf("filtered product rack = %+v, want Rak A1", page.Items[0].Rack)
	}

	page, err = service.ListProducts(ctx, app.ListProductsInput{Limit: 10, RackID: &second.ID})
	if err != nil || len(page.Items) != 1 {
		t.Fatalf("second rack filter = %d products, %v; want 1", len(page.Items), err)
	}

	all, err := service.ListProducts(ctx, app.ListProductsInput{Limit: 10})
	if err != nil || len(all.Items) != 3 {
		t.Fatalf("unfiltered = %d products, %v; want 3", len(all.Items), err)
	}
}
