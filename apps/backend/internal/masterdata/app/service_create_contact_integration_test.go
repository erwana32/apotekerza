//go:build integration

package app_test

import (
	"context"
	"testing"

	"github.com/erwana32/apotekerza/internal/masterdata/app"
	"github.com/erwana32/apotekerza/internal/masterdata/domain"
)

func TestCreateAndDeactivateContact_KeepsItReadableAndRecordsActors(t *testing.T) {
	ctx := context.Background()
	service, pool, creator := newService(t)
	updater := newActor(t, pool, "uji.kontak", "Uji Kontak")

	in := app.ContactInput{
		IsSupplier: true,
		IsCustomer: false,
		IsPBF:      true,
		Name:       "PBF Contoh",
		IsActive:   true,
	}
	created, err := service.CreateContact(ctx, creator, in)
	if err != nil {
		t.Fatalf("create contact: %v", err)
	}
	if created.CreatedBy == nil || created.CreatedBy.ID != creator.UserID ||
		created.CreatedBy.DisplayName != creator.DisplayName {
		t.Fatalf("createdBy = %+v, want %+v", created.CreatedBy, creator)
	}

	in.IsActive = false
	updated, err := service.UpdateContact(ctx, updater, created.ID, in)
	if err != nil {
		t.Fatalf("deactivate contact: %v", err)
	}
	if updated.CreatedBy == nil || updated.CreatedBy.ID != creator.UserID {
		t.Fatalf("createdBy changed on deactivate: %+v", updated.CreatedBy)
	}
	if updated.UpdatedBy == nil || updated.UpdatedBy.ID != updater.UserID {
		t.Fatalf("updatedBy = %+v, want %s", updated.UpdatedBy, updater.UserID)
	}

	stored, err := service.GetContact(ctx, created.ID)
	if err != nil {
		t.Fatalf("a deactivated contact must stay readable: %v", err)
	}
	if stored.IsActive {
		t.Fatal("contact is still active")
	}
	if stored.UpdatedBy == nil || stored.UpdatedBy.DisplayName != updater.DisplayName {
		t.Fatalf("joined actor = %+v, want %q", stored.UpdatedBy, updater.DisplayName)
	}

	events := auditEvents(t, pool, domain.EntityContact, created.ID)
	if len(events) != 2 || events[0].Action != domain.ActionCreate || events[1].Action != domain.ActionDeactivate {
		t.Fatalf("audit events = %v, want create then deactivate", events)
	}
	if events[0].ActorID == nil || *events[0].ActorID != creator.UserID ||
		events[1].ActorID == nil || *events[1].ActorID != updater.UserID {
		t.Fatalf("audit actors = %v, %v", events[0].ActorID, events[1].ActorID)
	}

	var rowCreator, rowUpdater string
	if err := pool.QueryRow(ctx, `
		SELECT created_by::text, updated_by::text FROM masterdata_contacts WHERE id = $1`, created.ID).
		Scan(&rowCreator, &rowUpdater); err != nil {
		t.Fatalf("read actor columns: %v", err)
	}
	if rowCreator != events[0].ActorID.String() || rowUpdater != events[1].ActorID.String() {
		t.Fatalf("actor columns %s/%s do not match audit %s/%s",
			rowCreator, rowUpdater, events[0].ActorID, events[1].ActorID)
	}
}

func TestCreateContact_RequiresARoleAndPBFMustBeSupplier(t *testing.T) {
	ctx := context.Background()
	service, _, actor := newService(t)

	_, err := service.CreateContact(ctx, actor, app.ContactInput{Name: "Tanpa Peran", IsActive: true})
	wantCode(t, err, "VALIDATION_FAILED")

	_, err = service.CreateContact(ctx, actor, app.ContactInput{
		Name: "PBF Tanpa Supplier", IsCustomer: true, IsPBF: true, IsActive: true,
	})
	wantCode(t, err, "VALIDATION_FAILED")
}
