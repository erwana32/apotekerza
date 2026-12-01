//go:build integration

package app_test

import (
	"context"
	"testing"

	"github.com/erwana32/apotekerza/internal/masterdata/app"
	"github.com/erwana32/apotekerza/internal/masterdata/domain"
	"github.com/erwana32/apotekerza/internal/platform/ids"
)

func companyInput(name string) app.CompanyInput {
	return app.CompanyInput{
		Name:                 name,
		LicenceNumber:        strPtr("SIA-0000/CONTOH/2026"),
		PharmacistInCharge:   strPtr("apt. Contoh Nama, S.Farm."),
		PharmacistSIPANumber: strPtr("SIPA-CONTOH-0001"),
		PharmacistSTRANumber: strPtr("STRA-CONTOH-0001"),
		IsActive:             true,
	}
}

func TestUpdateCompany_RecordsActorAndAudit(t *testing.T) {
	ctx := context.Background()
	service, pool, actor := newService(t)

	updated, err := service.UpdateCompany(ctx, actor, ids.DefaultCompanyID, companyInput("Apotek Uji"))
	if err != nil {
		t.Fatalf("update company: %v", err)
	}
	if updated.CreatedBy != nil {
		t.Fatalf("the seeded company was created by a user: %+v", updated.CreatedBy)
	}
	if updated.UpdatedBy == nil || updated.UpdatedBy.ID != actor.UserID ||
		updated.UpdatedBy.DisplayName != actor.DisplayName {
		t.Fatalf("updatedBy = %+v, want %+v", updated.UpdatedBy, actor)
	}

	stored, err := service.GetCompany(ctx, ids.DefaultCompanyID)
	if err != nil {
		t.Fatalf("get company: %v", err)
	}
	if stored.Name != "Apotek Uji" || stored.UpdatedBy == nil ||
		stored.UpdatedBy.DisplayName != actor.DisplayName {
		t.Fatalf("stored company = %+v", stored)
	}

	events := auditEvents(t, pool, domain.EntityCompany, ids.DefaultCompanyID)
	if len(events) != 1 || events[0].Action != domain.ActionUpdate {
		t.Fatalf("audit events = %v, want one update", events)
	}
	if events[0].ActorID == nil || *events[0].ActorID != actor.UserID {
		t.Fatalf("audit actor = %v, want %s", events[0].ActorID, actor.UserID)
	}
	var rowUpdater string
	if err := pool.QueryRow(ctx, `
		SELECT updated_by::text FROM masterdata_companies WHERE id = $1`, ids.DefaultCompanyID).
		Scan(&rowUpdater); err != nil {
		t.Fatalf("read updated_by: %v", err)
	}
	if rowUpdater != events[0].ActorID.String() {
		t.Fatalf("updated_by = %s, want audit actor %s", rowUpdater, events[0].ActorID)
	}
}

func TestUpdateCompany_RejectsDuplicateLicenceNumber(t *testing.T) {
	ctx := context.Background()
	service, pool, actor := newService(t)

	// A second company with a licence number is enough to make the update of
	// the first company collide; parent_id is left NULL because branches are
	// deferred.
	otherID := newID(t)
	_, err := pool.Exec(ctx, `
		INSERT INTO masterdata_companies (id, name, licence_number) VALUES ($1, $2, $3)`,
		otherID, "Apotek Lain", "SIA-LAIN/0001/2026")
	if err != nil {
		t.Fatalf("insert other company: %v", err)
	}

	in := companyInput("Apotek Uji")
	in.LicenceNumber = strPtr("SIA-LAIN/0001/2026")
	_, err = service.UpdateCompany(ctx, actor, ids.DefaultCompanyID, in)
	wantCode(t, err, "LICENCE_NUMBER_TAKEN")
}
