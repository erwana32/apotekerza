//go:build integration

package app_test

import (
	"context"
	"testing"

	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/erwana32/apotekerza/internal/masterdata/app"
	"github.com/erwana32/apotekerza/internal/masterdata/domain"
	"github.com/erwana32/apotekerza/internal/platform/ids"
)

// otherCompanyActor adds a second company and a user in it, to check that the
// masters are scoped by company.
func otherCompanyActor(t *testing.T, pool *pgxpool.Pool) app.Actor {
	t.Helper()
	companyID := newID(t)
	if _, err := pool.Exec(context.Background(), `INSERT INTO ms_companies (id, name) VALUES ($1, 'Apotek Uji Kedua')`, companyID); err != nil {
		t.Fatalf("insert second company: %v", err)
	}
	userID := newID(t)
	if _, err := pool.Exec(context.Background(), `
		INSERT INTO id_users (id, company_id, username, password_hash, display_name, is_active)
		VALUES ($1, $2, 'uji.kedua', 'test-hash', 'Uji Kedua', true)`, userID, companyID); err != nil {
		t.Fatalf("insert second user: %v", err)
	}
	return app.Actor{UserID: userID, CompanyID: companyID, DisplayName: "Uji Kedua"}
}

func mustCategory(t *testing.T, service *app.Service, actor app.Actor, name string) domain.ProductCategory {
	t.Helper()
	category, err := service.CreateProductCategory(context.Background(), actor, app.MasterInput{Name: name})
	if err != nil {
		t.Fatalf("create category %q: %v", name, err)
	}
	return category
}

func deactivateCategory(t *testing.T, service *app.Service, actor app.Actor, category domain.ProductCategory) {
	t.Helper()
	if _, err := service.UpdateProductCategory(context.Background(), actor, category.ID, app.MasterInput{Name: category.Name, IsActive: false}); err != nil {
		t.Fatalf("deactivate category %q: %v", category.Name, err)
	}
}

func TestCreateProductCategory_TrimsStartsActiveAndAudits(t *testing.T) {
	ctx := context.Background()
	service, pool, actor := newService(t)

	created, err := service.CreateProductCategory(ctx, actor, app.MasterInput{Name: "  Flu & Batuk  "})
	if err != nil {
		t.Fatalf("create: %v", err)
	}
	if created.Name != "Flu & Batuk" || !created.IsActive || created.CompanyID != actor.CompanyID {
		t.Fatalf("created = %+v, want trimmed, active, in the actor's company", created)
	}
	if created.CreatedBy == nil || created.CreatedBy.DisplayName != actor.DisplayName {
		t.Fatalf("created by = %+v, want the actor", created.CreatedBy)
	}

	events := auditEvents(t, pool, domain.EntityProductCategory, created.ID)
	if len(events) != 1 || events[0].Action != domain.ActionCreate {
		t.Fatalf("audit events = %+v, want one create", events)
	}
	if _, ok := events[0].Changes["name"]; !ok {
		t.Fatalf("create changes = %v, want the name", events[0].Changes)
	}
}

func TestCreateProductCategory_RejectsBadAndDuplicateNames(t *testing.T) {
	ctx := context.Background()
	service, _, actor := newService(t)
	mustCategory(t, service, actor, "Obat Bebas")

	_, err := service.CreateProductCategory(ctx, actor, app.MasterInput{Name: "  OBAT bebas "})
	wantCode(t, err, "PRODUCT_CATEGORY_NAME_TAKEN")

	for _, in := range []string{"   ", repeat("a", 61)} {
		_, err := service.CreateProductCategory(ctx, actor, app.MasterInput{Name: in})
		wantCode(t, err, "VALIDATION_FAILED")
	}
}

func repeat(s string, n int) string {
	out := ""
	for i := 0; i < n; i++ {
		out += s
	}
	return out
}

func TestProductCategory_NameIsFreeInAnotherCompany(t *testing.T) {
	service, pool, actor := newService(t)
	other := otherCompanyActor(t, pool)

	mustCategory(t, service, actor, "Vitamin")
	if _, err := service.CreateProductCategory(context.Background(), other, app.MasterInput{Name: "Vitamin"}); err != nil {
		t.Fatalf("the same name in another company: %v", err)
	}
}

func TestUpdateProductCategory_RenameDeactivateAndScope(t *testing.T) {
	ctx := context.Background()
	service, pool, actor := newService(t)
	other := otherCompanyActor(t, pool)

	category := mustCategory(t, service, actor, "Antibiotik")
	taken := mustCategory(t, service, actor, "Vitamin")

	renamed, err := service.UpdateProductCategory(ctx, actor, category.ID, app.MasterInput{Name: " Antibiotika ", IsActive: true})
	if err != nil || renamed.Name != "Antibiotika" {
		t.Fatalf("rename = %+v, %v", renamed, err)
	}
	_, err = service.UpdateProductCategory(ctx, actor, category.ID, app.MasterInput{Name: "vitamin", IsActive: true})
	wantCode(t, err, "PRODUCT_CATEGORY_NAME_TAKEN")

	deactivated, err := service.UpdateProductCategory(ctx, actor, taken.ID, app.MasterInput{Name: taken.Name, IsActive: false})
	if err != nil || deactivated.IsActive {
		t.Fatalf("deactivate = %+v, %v", deactivated, err)
	}
	events := auditEvents(t, pool, domain.EntityProductCategory, taken.ID)
	if len(events) != 2 || events[1].Action != domain.ActionDeactivate {
		t.Fatalf("audit = %+v, want create then deactivate", events)
	}
	events = auditEvents(t, pool, domain.EntityProductCategory, category.ID)
	rename, ok := events[1].Changes["name"].(map[string]any)
	if !ok || rename["from"] != "Antibiotik" || rename["to"] != "Antibiotika" {
		t.Fatalf("rename audit = %v, want Antibiotik -> Antibiotika", events[1].Changes)
	}

	// Another company can neither read nor change this category.
	_, err = service.GetProductCategory(ctx, other.CompanyID, category.ID)
	wantCode(t, err, "PRODUCT_CATEGORY_NOT_FOUND")
	_, err = service.UpdateProductCategory(ctx, other, category.ID, app.MasterInput{Name: "Dicuri", IsActive: true})
	wantCode(t, err, "PRODUCT_CATEGORY_NOT_FOUND")
	_, err = service.UpdateProductCategory(ctx, actor, newID(t), app.MasterInput{Name: "Tidak Ada", IsActive: true})
	wantCode(t, err, "PRODUCT_CATEGORY_NOT_FOUND")
}

func TestListProductCategories_SearchFilterAndPaging(t *testing.T) {
	ctx := context.Background()
	service, _, actor := newService(t)
	for _, name := range []string{"Antibiotik", "Analgesik", "Vitamin", "Antasida"} {
		mustCategory(t, service, actor, name)
	}
	inactive := mustCategory(t, service, actor, "Antiseptik")
	deactivateCategory(t, service, actor, inactive)

	names := func(page app.ProductCategoryPage) []string {
		out := make([]string, 0, len(page.Items))
		for _, item := range page.Items {
			out = append(out, item.Name)
		}
		return out
	}

	// Pages of two walk the whole set once, in name order, with no repeat.
	var walked []string
	cursor := ""
	for pages := 0; pages < 10; pages++ {
		page, err := service.ListProductCategories(ctx, actor.CompanyID, app.ListMastersInput{Limit: 2, Cursor: cursor})
		if err != nil {
			t.Fatalf("page %d: %v", pages, err)
		}
		walked = append(walked, names(page)...)
		if page.NextCursor == nil {
			break
		}
		cursor = *page.NextCursor
	}
	want := []string{"Analgesik", "Antasida", "Antibiotik", "Antiseptik", "Vitamin"}
	if len(walked) != len(want) {
		t.Fatalf("walked = %v, want %v", walked, want)
	}
	for i := range want {
		if walked[i] != want[i] {
			t.Fatalf("walked = %v, want %v", walked, want)
		}
	}

	active := true
	page, err := service.ListProductCategories(ctx, actor.CompanyID, app.ListMastersInput{Limit: 50, Search: "ant", IsActive: &active})
	if err != nil || len(page.Items) != 2 {
		t.Fatalf("search 'ant' among active = %v, %v; want Antasida and Antibiotik (Antiseptik is inactive)", names(page), err)
	}
	off := false
	page, _ = service.ListProductCategories(ctx, actor.CompanyID, app.ListMastersInput{Limit: 50, IsActive: &off})
	if len(page.Items) != 1 || page.Items[0].Name != "Antiseptik" {
		t.Fatalf("inactive = %v, want [Antiseptik]", names(page))
	}

	_, err = service.ListProductCategories(ctx, actor.CompanyID, app.ListMastersInput{Limit: 5, Cursor: "not-a-cursor"})
	wantCode(t, err, "VALIDATION_FAILED")
}

func TestUnitMaster_SeededDuplicateRenameAndScope(t *testing.T) {
	ctx := context.Background()
	service, pool, actor := newService(t)
	other := otherCompanyActor(t, pool)

	// The starter list is in place for the default company and not for a company
	// created after the migration: its master starts empty.
	page, err := service.ListUnits(ctx, ids.DefaultCompanyID, app.ListMastersInput{Limit: 100})
	if err != nil || len(page.Items) != 20 {
		t.Fatalf("seeded units = %d, %v; want 20", len(page.Items), err)
	}
	empty, err := service.ListUnits(ctx, other.CompanyID, app.ListMastersInput{Limit: 100})
	if err != nil || len(empty.Items) != 0 {
		t.Fatalf("units of a new company = %d, %v; want none", len(empty.Items), err)
	}

	_, err = service.CreateUnit(ctx, actor, app.MasterInput{Name: " TABLET "})
	wantCode(t, err, "UNIT_NAME_TAKEN")

	created, err := service.CreateUnit(ctx, actor, app.MasterInput{Name: "Botol Kecil"})
	if err != nil || !created.IsActive {
		t.Fatalf("create unit = %+v, %v", created, err)
	}
	events := auditEvents(t, pool, domain.EntityUnit, created.ID)
	if len(events) != 1 || events[0].Action != domain.ActionCreate {
		t.Fatalf("unit audit = %+v, want one create", events)
	}

	renamed, err := service.UpdateUnit(ctx, actor, created.ID, app.MasterInput{Name: "Botol Besar", IsActive: true})
	if err != nil || renamed.Name != "Botol Besar" {
		t.Fatalf("rename unit = %+v, %v", renamed, err)
	}
	_, err = service.UpdateUnit(ctx, actor, created.ID, app.MasterInput{Name: "strip", IsActive: true})
	wantCode(t, err, "UNIT_NAME_TAKEN")
	_, err = service.GetUnit(ctx, other.CompanyID, created.ID)
	wantCode(t, err, "UNIT_NOT_FOUND")
	_, err = service.UpdateUnit(ctx, other, created.ID, app.MasterInput{Name: "Dicuri", IsActive: true})
	wantCode(t, err, "UNIT_NOT_FOUND")

	if _, err := service.UpdateUnit(ctx, actor, created.ID, app.MasterInput{Name: "Botol Besar", IsActive: false}); err != nil {
		t.Fatalf("deactivate unit: %v", err)
	}
	events = auditEvents(t, pool, domain.EntityUnit, created.ID)
	if got := events[len(events)-1].Action; got != domain.ActionDeactivate {
		t.Fatalf("last unit audit action = %q, want deactivate", got)
	}
}
