//go:build integration

package httpapi

import (
	"context"
	"testing"

	"github.com/google/uuid"
	openapi_types "github.com/oapi-codegen/runtime/types"

	"github.com/erwana32/apotekerza/internal/identity"
	"github.com/erwana32/apotekerza/internal/platform/http/gen"
)

func wantAPICode(t *testing.T, err error, code string) {
	t.Helper()
	apiErr, ok := err.(interface{ Code() string })
	if err == nil || !ok || apiErr.Code() != code {
		t.Fatalf("error = %v, want code %s", err, code)
	}
}

func TestProductCategory_CreateGetUpdateListThroughTheHandler(t *testing.T) {
	h, _, session := newHandler(t)
	ctx := identity.WithSession(context.Background(), session)

	response, err := h.CreateProductCategory(ctx, gen.CreateProductCategoryRequestObject{
		Body: &gen.CreateProductCategoryRequest{Name: "  Obat Bebas "},
	})
	if err != nil {
		t.Fatalf("create: %v", err)
	}
	created := response.(gen.CreateProductCategory201JSONResponse)
	if created.Name != "Obat Bebas" || !created.IsActive {
		t.Fatalf("created = %+v, want trimmed and active", created)
	}
	if created.CreatedBy == nil || created.CreatedBy.DisplayName != session.DisplayName {
		t.Fatalf("createdBy = %+v, want the session user", created.CreatedBy)
	}

	_, err = h.CreateProductCategory(ctx, gen.CreateProductCategoryRequestObject{
		Body: &gen.CreateProductCategoryRequest{Name: "OBAT BEBAS"},
	})
	wantAPICode(t, err, "PRODUCT_CATEGORY_NAME_TAKEN")
	_, err = h.CreateProductCategory(ctx, gen.CreateProductCategoryRequestObject{})
	wantAPICode(t, err, "VALIDATION_FAILED")

	got, err := h.GetProductCategory(ctx, gen.GetProductCategoryRequestObject{ProductCategoryId: created.Id})
	if err != nil || got.(gen.GetProductCategory200JSONResponse).Name != "Obat Bebas" {
		t.Fatalf("get = %+v, %v", got, err)
	}
	_, err = h.GetProductCategory(ctx, gen.GetProductCategoryRequestObject{ProductCategoryId: openapi_types.UUID(uuid.New())})
	wantAPICode(t, err, "PRODUCT_CATEGORY_NOT_FOUND")

	updated, err := h.UpdateProductCategory(ctx, gen.UpdateProductCategoryRequestObject{
		ProductCategoryId: created.Id,
		Body:              &gen.UpdateProductCategoryRequest{Name: "Obat Bebas Plus", IsActive: false},
	})
	if err != nil {
		t.Fatalf("update: %v", err)
	}
	if u := updated.(gen.UpdateProductCategory200JSONResponse); u.Name != "Obat Bebas Plus" || u.IsActive {
		t.Fatalf("updated = %+v, want renamed and inactive", u)
	}

	inactive := false
	list, err := h.ListProductCategories(ctx, gen.ListProductCategoriesRequestObject{
		Params: gen.ListProductCategoriesParams{IsActive: &inactive, Search: ptr("plus")},
	})
	if err != nil {
		t.Fatalf("list: %v", err)
	}
	page := list.(gen.ListProductCategories200JSONResponse)
	if len(page.Items) != 1 || page.Items[0].Name != "Obat Bebas Plus" || page.NextCursor != nil {
		t.Fatalf("list = %+v, want the one inactive match and no next page", page)
	}
}

func TestUnit_CreateUpdateListThroughTheHandler(t *testing.T) {
	h, _, session := newHandler(t)
	ctx := identity.WithSession(context.Background(), session)

	// The starter list is there: 20 units, and "tablet" is taken in any case.
	list, err := h.ListUnits(ctx, gen.ListUnitsRequestObject{Params: gen.ListUnitsParams{}})
	if err != nil || len(list.(gen.ListUnits200JSONResponse).Items) != 20 {
		t.Fatalf("seeded units = %v, %v; want 20", list, err)
	}
	_, err = h.CreateUnit(ctx, gen.CreateUnitRequestObject{Body: &gen.CreateUnitRequest{Name: "tablet"}})
	wantAPICode(t, err, "UNIT_NAME_TAKEN")

	response, err := h.CreateUnit(ctx, gen.CreateUnitRequestObject{Body: &gen.CreateUnitRequest{Name: "Botol Kecil"}})
	if err != nil {
		t.Fatalf("create: %v", err)
	}
	created := response.(gen.CreateUnit201JSONResponse)

	renamed, err := h.UpdateUnit(ctx, gen.UpdateUnitRequestObject{
		UnitId: created.Id, Body: &gen.UpdateUnitRequest{Name: "Botol Besar", IsActive: true},
	})
	if err != nil || renamed.(gen.UpdateUnit200JSONResponse).Name != "Botol Besar" {
		t.Fatalf("rename = %+v, %v", renamed, err)
	}
	_, err = h.GetUnit(ctx, gen.GetUnitRequestObject{UnitId: openapi_types.UUID(uuid.New())})
	wantAPICode(t, err, "UNIT_NOT_FOUND")

	// A page of five walks on with a cursor.
	limit := gen.Limit(5)
	first, err := h.ListUnits(ctx, gen.ListUnitsRequestObject{Params: gen.ListUnitsParams{Limit: &limit}})
	if err != nil {
		t.Fatalf("list page: %v", err)
	}
	page := first.(gen.ListUnits200JSONResponse)
	if len(page.Items) != 5 || page.NextCursor == nil {
		t.Fatalf("first page = %d items, cursor %v; want 5 and a cursor", len(page.Items), page.NextCursor)
	}
	cursor := gen.Cursor(*page.NextCursor)
	second, err := h.ListUnits(ctx, gen.ListUnitsRequestObject{Params: gen.ListUnitsParams{Limit: &limit, Cursor: &cursor}})
	if err != nil || second.(gen.ListUnits200JSONResponse).Items[0].Id == page.Items[0].Id {
		t.Fatalf("second page repeats the first: %v", err)
	}
}

func TestMasterHandlers_WithoutSessionFailClosed(t *testing.T) {
	h, _, _ := newHandler(t)
	ctx := context.Background()

	_, err := h.ListUnits(ctx, gen.ListUnitsRequestObject{})
	if err == nil {
		t.Fatal("ListUnits without a session must fail closed")
	}
	_, err = h.CreateProductCategory(ctx, gen.CreateProductCategoryRequestObject{
		Body: &gen.CreateProductCategoryRequest{Name: "Tanpa Sesi"},
	})
	if err == nil {
		t.Fatal("CreateProductCategory without a session must fail closed")
	}
}

func TestProduct_CategoriesAndUnitsThroughTheHandler(t *testing.T) {
	h, pool, session := newHandler(t)
	ctx := identity.WithSession(context.Background(), session)

	flu, err := h.CreateProductCategory(ctx, gen.CreateProductCategoryRequestObject{Body: &gen.CreateProductCategoryRequest{Name: "Flu & Batuk"}})
	if err != nil {
		t.Fatalf("create category: %v", err)
	}
	free, _ := h.CreateProductCategory(ctx, gen.CreateProductCategoryRequestObject{Body: &gen.CreateProductCategoryRequest{Name: "Obat Bebas"}})
	fluID := flu.(gen.CreateProductCategory201JSONResponse).Id
	freeID := free.(gen.CreateProductCategory201JSONResponse).Id

	body := newProductBody(t, pool)
	body.CategoryIds = &[]openapi_types.UUID{freeID, fluID}
	response, err := h.CreateProduct(ctx, gen.CreateProductRequestObject{Body: body})
	if err != nil {
		t.Fatalf("create product: %v", err)
	}
	created := response.(gen.CreateProduct201JSONResponse)
	if len(created.Categories) != 2 || created.Categories[0].Name != "Flu & Batuk" || created.Categories[1].Name != "Obat Bebas" {
		t.Fatalf("categories = %+v, want both ordered by name", created.Categories)
	}
	if created.Units[0].UnitName != "Tablet" || uuid.UUID(created.Units[0].UnitId) == uuid.Nil {
		t.Fatalf("unit = %+v, want the id and the master name", created.Units[0])
	}

	// A product with no categories shows an empty array, never null.
	plain := newProductBody(t, pool)
	plain.Code = "obt-0002"
	response, err = h.CreateProduct(ctx, gen.CreateProductRequestObject{Body: plain})
	if err != nil {
		t.Fatalf("create plain product: %v", err)
	}
	if got := response.(gen.CreateProduct201JSONResponse).Categories; got == nil || len(got) != 0 {
		t.Fatalf("categories = %#v, want an empty, non-nil list", got)
	}

	// The list filter keeps only the products that have the category.
	list, err := h.ListProducts(ctx, gen.ListProductsRequestObject{Params: gen.ListProductsParams{CategoryId: &fluID}})
	if err != nil {
		t.Fatalf("list by category: %v", err)
	}
	page := list.(gen.ListProducts200JSONResponse)
	if len(page.Items) != 1 || page.Items[0].Id != created.Id || len(page.Items[0].Categories) != 2 {
		t.Fatalf("filtered list = %+v, want only the categorised product", page.Items)
	}

	// Limit and bad references come back as the documented codes.
	tooMany := newProductBody(t, pool)
	tooMany.Code = "obt-0003"
	extra := []openapi_types.UUID{freeID, fluID}
	for i := 0; i < 2; i++ {
		c, err := h.CreateProductCategory(ctx, gen.CreateProductCategoryRequestObject{
			Body: &gen.CreateProductCategoryRequest{Name: "Tambahan " + string(rune('A'+i))},
		})
		if err != nil {
			t.Fatalf("create extra category: %v", err)
		}
		extra = append(extra, c.(gen.CreateProductCategory201JSONResponse).Id)
	}
	tooMany.CategoryIds = &extra
	_, err = h.CreateProduct(ctx, gen.CreateProductRequestObject{Body: tooMany})
	wantAPICode(t, err, "PRODUCT_CATEGORY_LIMIT_EXCEEDED")

	unknown := newProductBody(t, pool)
	unknown.Code = "obt-0004"
	unknown.CategoryIds = &[]openapi_types.UUID{openapi_types.UUID(uuid.New())}
	_, err = h.CreateProduct(ctx, gen.CreateProductRequestObject{Body: unknown})
	wantAPICode(t, err, "PRODUCT_CATEGORY_NOT_FOUND")

	badUnit := newProductBody(t, pool)
	badUnit.Code = "obt-0005"
	badUnit.Units[1].UnitId = openapi_types.UUID(uuid.New())
	_, err = h.CreateProduct(ctx, gen.CreateProductRequestObject{Body: badUnit})
	wantAPICode(t, err, "UNIT_NOT_FOUND")
}
