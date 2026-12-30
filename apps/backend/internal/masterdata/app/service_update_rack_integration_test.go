//go:build integration

package app_test

import (
	"context"
	"testing"

	"github.com/erwana32/apotekerza/internal/masterdata/app"
	"github.com/erwana32/apotekerza/internal/masterdata/domain"
)

func TestUpdateRack_RenameDeactivateAndScope(t *testing.T) {
	ctx := context.Background()
	service, pool, actor := newService(t)
	other := otherCompanyActor(t, pool)

	rack := mustRack(t, service, actor, "Rak A1")
	taken := mustRack(t, service, actor, "Rak B2")

	renamed, err := service.UpdateRack(ctx, actor, rack.ID, app.MasterInput{Name: " Rak A2 ", IsActive: true})
	if err != nil || renamed.Name != "Rak A2" {
		t.Fatalf("rename = %+v, %v", renamed, err)
	}
	_, err = service.UpdateRack(ctx, actor, rack.ID, app.MasterInput{Name: "rak b2", IsActive: true})
	wantCode(t, err, "RACK_NAME_TAKEN")

	deactivated, err := service.UpdateRack(ctx, actor, taken.ID, app.MasterInput{Name: taken.Name, IsActive: false})
	if err != nil || deactivated.IsActive {
		t.Fatalf("deactivate = %+v, %v", deactivated, err)
	}
	events := auditEvents(t, pool, domain.EntityRack, taken.ID)
	if len(events) != 2 || events[1].Action != domain.ActionDeactivate {
		t.Fatalf("audit = %+v, want create then deactivate", events)
	}

	// Another company can neither read nor change this rack.
	_, err = service.GetRack(ctx, other.CompanyID, rack.ID)
	wantCode(t, err, "RACK_NOT_FOUND")
	_, err = service.UpdateRack(ctx, other, rack.ID, app.MasterInput{Name: "Dicuri", IsActive: true})
	wantCode(t, err, "RACK_NOT_FOUND")
	_, err = service.UpdateRack(ctx, actor, newID(t), app.MasterInput{Name: "Tidak Ada", IsActive: true})
	wantCode(t, err, "RACK_NOT_FOUND")
}
