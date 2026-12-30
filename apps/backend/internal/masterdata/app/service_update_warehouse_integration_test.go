//go:build integration

package app_test

import (
	"context"
	"testing"

	"github.com/erwana32/apotekerza/internal/masterdata/app"
	"github.com/erwana32/apotekerza/internal/masterdata/domain"
)

func TestUpdateWarehouse_RenameHeadDeactivateAndScope(t *testing.T) {
	ctx := context.Background()
	service, pool, actor := newService(t)
	other := otherCompanyActor(t, pool)

	warehouse := mustWarehouse(t, service, actor, "Gudang Uji", nil)
	taken := mustWarehouse(t, service, actor, "Gudang Samping", nil)

	renamed, err := service.UpdateWarehouse(ctx, actor, warehouse.ID, app.WarehouseInput{
		Name:     " Gudang Uji ",
		HeadName: strPtr("Siti Aminah"),
		IsActive: true,
	})
	if err != nil || renamed.Name != "Gudang Uji" {
		t.Fatalf("rename = %+v, %v", renamed, err)
	}
	if renamed.HeadName == nil || *renamed.HeadName != "Siti Aminah" {
		t.Fatalf("head = %v, want Siti Aminah", renamed.HeadName)
	}
	_, err = service.UpdateWarehouse(ctx, actor, warehouse.ID, app.WarehouseInput{
		Name: "gudang samping", IsActive: true,
	})
	wantCode(t, err, "WAREHOUSE_NAME_TAKEN")

	deactivated, err := service.UpdateWarehouse(ctx, actor, taken.ID, app.WarehouseInput{
		Name: taken.Name, IsActive: false,
	})
	if err != nil || deactivated.IsActive {
		t.Fatalf("deactivate = %+v, %v", deactivated, err)
	}
	events := auditEvents(t, pool, domain.EntityWarehouse, taken.ID)
	if len(events) != 2 || events[1].Action != domain.ActionDeactivate {
		t.Fatalf("audit = %+v, want create then deactivate", events)
	}

	// Another company can neither read nor change this warehouse.
	_, err = service.GetWarehouse(ctx, other.CompanyID, warehouse.ID)
	wantCode(t, err, "WAREHOUSE_NOT_FOUND")
	_, err = service.UpdateWarehouse(ctx, other, warehouse.ID, app.WarehouseInput{
		Name: "Dicuri", IsActive: true,
	})
	wantCode(t, err, "WAREHOUSE_NOT_FOUND")
	_, err = service.UpdateWarehouse(ctx, actor, newID(t), app.WarehouseInput{
		Name: "Tidak Ada", IsActive: true,
	})
	wantCode(t, err, "WAREHOUSE_NOT_FOUND")
}

// TestUpdateWarehouse_TheDefaultCannotBeDeactivated keeps the rule of the
// migration: the company always has one active default warehouse.
func TestUpdateWarehouse_TheDefaultCannotBeDeactivated(t *testing.T) {
	ctx := context.Background()
	service, _, actor := newService(t)

	// The migration seeds one default warehouse per company.
	page, err := service.ListWarehouses(ctx, actor.CompanyID, app.ListMastersInput{Limit: 50, Search: "Gudang Utama"})
	if err != nil || len(page.Items) != 1 {
		t.Fatalf("seeded default = %+v, %v; want one", page.Items, err)
	}
	defaultWarehouse := page.Items[0]
	if !defaultWarehouse.IsDefault || !defaultWarehouse.IsActive {
		t.Fatalf("seeded default = %+v, want the active default", defaultWarehouse)
	}

	_, err = service.UpdateWarehouse(ctx, actor, defaultWarehouse.ID, app.WarehouseInput{
		Name: defaultWarehouse.Name, IsActive: false,
	})
	wantCode(t, err, "DEFAULT_WAREHOUSE_REQUIRED")

	// It stayed active: the rejected change left the row alone.
	stored, err := service.GetWarehouse(ctx, actor.CompanyID, defaultWarehouse.ID)
	if err != nil || !stored.IsActive {
		t.Fatalf("default after the rejected change = %+v, %v; want active", stored, err)
	}
}
