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

func TestRack_CreateGetUpdateListThroughTheHandler(t *testing.T) {
	h, _, session := newHandler(t)
	ctx := identity.WithSession(context.Background(), session)

	response, err := h.CreateRack(ctx, gen.CreateRackRequestObject{
		Body: &gen.CreateRackRequest{Name: "  Rak A1  "},
	})
	if err != nil {
		t.Fatalf("create: %v", err)
	}
	created := response.(gen.CreateRack201JSONResponse)
	if created.Name != "Rak A1" || !created.IsActive {
		t.Fatalf("created = %+v, want trimmed and active", created)
	}

	_, err = h.CreateRack(ctx, gen.CreateRackRequestObject{Body: &gen.CreateRackRequest{Name: "rak a1"}})
	wantAPICode(t, err, "RACK_NAME_TAKEN")
	_, err = h.CreateRack(ctx, gen.CreateRackRequestObject{})
	wantAPICode(t, err, "VALIDATION_FAILED")

	got, err := h.GetRack(ctx, gen.GetRackRequestObject{RackId: created.Id})
	if err != nil || got.(gen.GetRack200JSONResponse).Name != "Rak A1" {
		t.Fatalf("get = %+v, %v", got, err)
	}
	_, err = h.GetRack(ctx, gen.GetRackRequestObject{RackId: openapi_types.UUID(uuid.New())})
	wantAPICode(t, err, "RACK_NOT_FOUND")

	updated, err := h.UpdateRack(ctx, gen.UpdateRackRequestObject{
		RackId: created.Id,
		Body:   &gen.UpdateRackRequest{Name: "Rak A2", IsActive: false},
	})
	if err != nil {
		t.Fatalf("update: %v", err)
	}
	if u := updated.(gen.UpdateRack200JSONResponse); u.Name != "Rak A2" || u.IsActive {
		t.Fatalf("updated = %+v, want renamed and inactive", u)
	}

	inactive := false
	list, err := h.ListRacks(ctx, gen.ListRacksRequestObject{
		Params: gen.ListRacksParams{IsActive: &inactive, Search: ptr("a2")},
	})
	if err != nil {
		t.Fatalf("list: %v", err)
	}
	page := list.(gen.ListRacks200JSONResponse)
	if len(page.Items) != 1 || page.Items[0].Name != "Rak A2" || page.NextCursor != nil {
		t.Fatalf("list = %+v, want the one inactive match and no next page", page)
	}
}
