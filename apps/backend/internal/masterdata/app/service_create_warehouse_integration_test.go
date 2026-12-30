//go:build integration

package app_test

import (
	"context"
	"testing"

	"github.com/erwana32/apotekerza/internal/masterdata/app"
	"github.com/erwana32/apotekerza/internal/masterdata/domain"
)

// mustWarehouse adds a warehouse to the company's master and fails the test if
// it cannot.
func mustWarehouse(t *testing.T, service *app.Service, actor app.Actor, name string, head *string) domain.Warehouse {
	t.Helper()
	warehouse, err := service.CreateWarehouse(context.Background(), actor, app.WarehouseInput{
		Name:     name,
		HeadName: head,
	})
	if err != nil {
		t.Fatalf("create warehouse %q: %v", name, err)
	}
	return warehouse
}

func TestCreateWarehouse_TrimsNameHeadAndAudits(t *testing.T) {
	ctx := context.Background()
	service, pool, actor := newService(t)

	created, err := service.CreateWarehouse(ctx, actor, app.WarehouseInput{
		Name:     "  Gudang Uji  ",
		HeadName: strPtr("  Budi Santoso  "),
	})
	if err != nil {
		t.Fatalf("create: %v", err)
	}
	if created.Name != "Gudang Uji" {
		t.Fatalf("name = %q, want the trimmed value", created.Name)
	}
	if created.HeadName == nil || *created.HeadName != "Budi Santoso" {
		t.Fatalf("head = %v, want Budi Santoso", created.HeadName)
	}
	if !created.IsActive {
		t.Fatalf("created = %+v, want active", created)
	}
	// The API never sets the default: the seed owns it (decided 2026-12-05).
	if created.IsDefault {
		t.Fatalf("created = %+v, want not the default", created)
	}
	if created.CompanyID != actor.CompanyID {
		t.Fatalf("company = %s, want the actor's company", created.CompanyID)
	}

	events := auditEvents(t, pool, domain.EntityWarehouse, created.ID)
	if len(events) != 1 || events[0].Action != domain.ActionCreate {
		t.Fatalf("audit events = %+v, want one create", events)
	}
	if _, ok := events[0].Changes["name"]; !ok {
		t.Fatalf("create changes = %v, want the name", events[0].Changes)
	}
	if _, ok := events[0].Changes["headName"]; !ok {
		t.Fatalf("create changes = %v, want the head", events[0].Changes)
	}
}

func TestCreateWarehouse_EmptyHeadBecomesNull(t *testing.T) {
	ctx := context.Background()
	service, _, actor := newService(t)

	created, err := service.CreateWarehouse(ctx, actor, app.WarehouseInput{
		Name:     "Gudang Tanpa Kepala",
		HeadName: strPtr("   "),
	})
	if err != nil {
		t.Fatalf("create: %v", err)
	}
	if created.HeadName != nil {
		t.Fatalf("head = %v, want NULL for a blank head", *created.HeadName)
	}
}

func TestCreateWarehouse_RejectsBadAndDuplicateNames(t *testing.T) {
	ctx := context.Background()
	service, _, actor := newService(t)
	mustWarehouse(t, service, actor, "Gudang Uji", nil)

	_, err := service.CreateWarehouse(ctx, actor, app.WarehouseInput{Name: "  GUDANG uji "})
	wantCode(t, err, "WAREHOUSE_NAME_TAKEN")

	for _, in := range []string{"   ", repeat("a", 61)} {
		_, err := service.CreateWarehouse(ctx, actor, app.WarehouseInput{Name: in})
		wantCode(t, err, "VALIDATION_FAILED")
	}

	// A head longer than 80 characters is a validation error on the head field.
	_, err = service.CreateWarehouse(ctx, actor, app.WarehouseInput{
		Name:     "Gudang Baru",
		HeadName: strPtr(repeat("a", 81)),
	})
	wantCode(t, err, "VALIDATION_FAILED")
}

func TestCreateWarehouse_TheNameIsFreeInAnotherCompany(t *testing.T) {
	service, pool, actor := newService(t)
	other := otherCompanyActor(t, pool)

	mustWarehouse(t, service, actor, "Gudang Uji", nil)
	if _, err := service.CreateWarehouse(context.Background(), other, app.WarehouseInput{Name: "Gudang Uji"}); err != nil {
		t.Fatalf("the same name in another company: %v", err)
	}
}
