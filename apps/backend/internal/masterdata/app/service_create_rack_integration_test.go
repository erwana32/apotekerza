//go:build integration

package app_test

import (
	"context"
	"testing"

	"github.com/erwana32/apotekerza/internal/masterdata/app"
	"github.com/erwana32/apotekerza/internal/masterdata/domain"
)

// mustRack adds a rack to the company's master and fails the test if it cannot.
func mustRack(t *testing.T, service *app.Service, actor app.Actor, name string) domain.Rack {
	t.Helper()
	rack, err := service.CreateRack(context.Background(), actor, app.MasterInput{Name: name})
	if err != nil {
		t.Fatalf("create rack %q: %v", name, err)
	}
	return rack
}

func TestCreateRack_TrimsStartsActiveAndAudits(t *testing.T) {
	ctx := context.Background()
	service, pool, actor := newService(t)

	created, err := service.CreateRack(ctx, actor, app.MasterInput{Name: "  Rak A1  "})
	if err != nil {
		t.Fatalf("create: %v", err)
	}
	if created.Name != "Rak A1" || !created.IsActive || created.CompanyID != actor.CompanyID {
		t.Fatalf("created = %+v, want trimmed, active, in the actor's company", created)
	}
	if created.CreatedBy == nil || created.CreatedBy.DisplayName != actor.DisplayName {
		t.Fatalf("created by = %+v, want the actor", created.CreatedBy)
	}

	events := auditEvents(t, pool, domain.EntityRack, created.ID)
	if len(events) != 1 || events[0].Action != domain.ActionCreate {
		t.Fatalf("audit events = %+v, want one create", events)
	}
	if _, ok := events[0].Changes["name"]; !ok {
		t.Fatalf("create changes = %v, want the name", events[0].Changes)
	}
}

func TestCreateRack_RejectsBadAndDuplicateNames(t *testing.T) {
	ctx := context.Background()
	service, _, actor := newService(t)
	mustRack(t, service, actor, "Rak A1")

	_, err := service.CreateRack(ctx, actor, app.MasterInput{Name: "  rak a1 "})
	wantCode(t, err, "RACK_NAME_TAKEN")

	for _, in := range []string{"   ", repeat("a", 61)} {
		_, err := service.CreateRack(ctx, actor, app.MasterInput{Name: in})
		wantCode(t, err, "VALIDATION_FAILED")
	}
}

func TestCreateRack_TheNameIsFreeInAnotherCompany(t *testing.T) {
	service, pool, actor := newService(t)
	other := otherCompanyActor(t, pool)

	mustRack(t, service, actor, "Rak A1")
	if _, err := service.CreateRack(context.Background(), other, app.MasterInput{Name: "Rak A1"}); err != nil {
		t.Fatalf("the same name in another company: %v", err)
	}
}
